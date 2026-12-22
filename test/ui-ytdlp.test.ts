// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../src/components/Toast';
import MediaDownloadPanel from '../src/components/agent/MediaDownloadPanel';
import {
  installUiBridge,
  sampleSettings,
  sampleYtdlpInspect,
  sampleYtdlpPlaylist,
  sampleYtdlpStatus,
  type UiBridge,
} from './helpers/ui-bridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ok = (data: any) => ({ ok: true, data });
let bridge: UiBridge;
let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  bridge = installUiBridge();
  bridge.install();
});

afterEach(() => {
  if (root && container) {
    act(() => root?.unmount());
    container.remove();
  }
  root = null;
  container = null;
  delete (window as any).nexus;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function mount(element: ReactElement) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(createElement(ToastProvider, null, element));
  });
  return container;
}

async function flush(ms = 15) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function buttonByText(label: string | RegExp): HTMLButtonElement {
  const found = Array.from(document.querySelectorAll('button')).find((item) =>
    label instanceof RegExp ? label.test(item.textContent || '') : (item.textContent || '').includes(label),
  );
  if (!found) throw new Error(`Bouton introuvable : ${String(label)}`);
  return found;
}

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
  });
}

async function setValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('Carte Télécharger un média', () => {
  it('affiche version, chemin, mode dégradé et inspecte sans télécharger', async () => {
    bridge.handlers['ytdlp.status'] = vi.fn(async () => ok(sampleYtdlpStatus({
      degraded: true,
      mode: 'degrade',
      ffmpeg: { available: false, ffmpeg: '', ffprobe: '', version: '' },
    })));
    const inspect = vi.fn(async (url: string) => ok(sampleYtdlpInspect(url)));
    const download = vi.fn();
    bridge.handlers['ytdlp.inspect'] = inspect;
    bridge.handlers['ytdlp.download'] = download;
    mount(createElement(MediaDownloadPanel));
    await flush(25);
    expect(document.body.textContent).toContain('Télécharger un média');
    expect(document.body.textContent).toContain('yt-dlp installé');
    expect(document.body.textContent).toContain('2026.12.12');
    expect(document.body.textContent).toContain('C:/outils/yt-dlp.exe');
    expect(document.body.textContent).toContain('mode dégradé');
    expect(document.body.textContent).toContain('C:/travail/Medias');
    expect(document.body.textContent).toContain('droits');

    await setValue(document.querySelector('#ytdlp-url') as HTMLInputElement, 'https://exemple.test/video');
    await click(buttonByText('Inspecter (sans télécharger)'));
    await flush(25);
    expect(inspect).toHaveBeenCalledWith('https://exemple.test/video');
    expect(document.body.textContent).toContain('Métadonnées inspectées (données non fiables, aucun fichier écrit)');
    expect(document.body.textContent).toContain('Vidéo de démonstration');
    expect(document.body.textContent).toContain('Auteur test');
    expect(document.body.textContent).toContain('Sous-titres manuels : fr');
    expect(document.body.textContent).toContain('automatiques : en');
    expect(download).not.toHaveBeenCalled();
  });

  it('télécharge une vidéo, enchaîne audio puis Hex et récupère les sous-titres', async () => {
    const download = vi.fn(async (payload: any) => ok({
      ok: true, kind: payload.kind, url: payload.url, title: 'Vidéo de démonstration', durationSeconds: 120,
      quality: payload.kind === 'video' ? payload.quality : '', audioFormat: payload.kind === 'audio' ? payload.audioFormat : '',
      name: payload.kind === 'audio' ? 'audio.m4a' : 'video.mp4',
      relativePath: payload.kind === 'audio' ? 'Medias/audio.m4a' : 'Medias/video.mp4',
      path: payload.kind === 'audio' ? 'C:/travail/Medias/audio.m4a' : 'C:/travail/Medias/video.mp4', bytes: 2048,
      files: [{ name: 'fichier', relativePath: 'Medias/fichier', path: 'C:/travail/Medias/fichier', bytes: 2048 }],
    }));
    bridge.handlers['ytdlp.download'] = download;
    const transcribe = vi.fn(async (path: string) => ok({
      ok: true, path: 'C:/travail/Medias/audio.m4a', relativePath: path, chars: 13, truncated: false, text: 'Texte transcrit', durationMs: 10,
    }));
    const saveTranscript = vi.fn(async (name: string, text: string, kind: string) => ok({
      ok: true, kind, title: name, path: 'C:/travail/Hex/Transcriptions/x.md', relativePath: 'Hex/Transcriptions/x.md', bytes: 80, chars: text.length, indexed: true, index: null, brain: { written: true },
    }));
    bridge.handlers['hex.transcribe'] = transcribe;
    bridge.handlers['hex.saveTranscript'] = saveTranscript;
    const subtitles = vi.fn(async (payload: any) => ok({
      ok: true, url: payload.url, title: 'Vidéo de démonstration', uploader: 'Auteur test', durationSeconds: 120,
      language: payload.lang, auto: payload.auto, typeLabel: payload.auto ? 'automatiques' : 'manuels',
      relativePath: 'Medias/video-sous-titres.md', path: 'C:/travail/Medias/video-sous-titres.md', name: 'video-sous-titres.md',
      bytes: 512, chars: 42, truncated: false, textPreview: 'Bonjour',
      thumbnail: { name: 'video-miniature.jpg', relativePath: 'Medias/video-miniature.jpg', path: 'C:/travail/Medias/video-miniature.jpg', bytes: 1024, format: 'jpg' },
      thumbnailWarning: '', brain: { written: true, path: 'C:/cerveau/01_Sources/note.md' },
    }));
    bridge.handlers['ytdlp.subtitles'] = subtitles;
    bridge.handlers['ytdlp.inspect'] = vi.fn(async (url: string) => ok(sampleYtdlpInspect(url)));
    mount(createElement(MediaDownloadPanel));
    await flush(25);

    await setValue(document.querySelector('#ytdlp-url') as HTMLInputElement, 'https://exemple.test/video');
    await setValue(document.querySelector('#ytdlp-kind') as HTMLSelectElement, 'video');
    await setValue(document.querySelector('#ytdlp-quality') as HTMLSelectElement, '480p');
    await click(buttonByText('Télécharger la vidéo'));
    await flush(30);
    expect(download).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://exemple.test/video', kind: 'video', quality: '480p',
    }));
    expect(document.body.textContent).toContain('Medias/video.mp4');

    await setValue(document.querySelector('#ytdlp-kind') as HTMLSelectElement, 'audio');
    await setValue(document.querySelector('#ytdlp-audio-format') as HTMLSelectElement, 'mp3');
    await click(buttonByText('Extraire l’audio et transcrire avec Hex'));
    await flush(40);
    expect(download).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'audio', audioFormat: 'mp3' }));
    expect(transcribe).toHaveBeenCalledWith('Medias/audio.m4a');
    expect(saveTranscript).toHaveBeenCalledWith('Vidéo de démonstration', 'Texte transcrit', 'transcription');
    expect(document.body.textContent).toContain('Transcription Hex enregistrée');

    await setValue(document.querySelector('#ytdlp-kind') as HTMLSelectElement, 'subtitles');
    await flush(10);
    await click(buttonByText('Inspecter (sans télécharger)'));
    await flush(25);
    const checkbox = Array.from(document.querySelectorAll('label')).find((label) => label.textContent?.includes('Joindre la miniature'))?.querySelector('input') as HTMLInputElement;
    await click(checkbox);
    await click(buttonByText('Récupérer les sous-titres en Markdown'));
    await flush(40);
    expect(subtitles).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://exemple.test/video', lang: 'fr', auto: false, includeThumbnail: true,
    }));
    expect(document.body.textContent).toContain('Sous-titres manuels (fr) : Medias/video-sous-titres.md');
    expect(document.body.textContent).toContain('Note source ajoutée au cerveau Obsidian');
    expect(document.body.textContent).toContain('Medias/video-miniature.jpg');
    expect(document.body.textContent).not.toContain('http://');
    expect(sampleSettings().allowedRoot).toBe('C:/travail');
  });

  it('affiche la playlist, limite la sélection à 5 et télécharge seulement les éléments cochés', async () => {
    bridge.handlers['ytdlp.playlist'] = vi.fn(async (url: string) => ok(sampleYtdlpPlaylist(url, {
      count: 7,
      entries: Array.from({ length: 7 }, (_, i) => ({
        index: i + 1, id: `v${i + 1}`, title: `Élément ${i + 1}`, uploader: 'Auteur', durationSeconds: 60, url: `https://exemple.test/v/${i + 1}`,
      })),
    })));
    const download = vi.fn(async (payload: any) => ok({
      ok: true, kind: payload.kind, url: payload.url, title: 'Playlist test', durationSeconds: 120,
      quality: payload.quality || '', audioFormat: '', name: 'video.mp4', relativePath: 'Medias/video.mp4',
      path: 'C:/travail/Medias/video.mp4', bytes: 1024,
      files: Array.from({ length: 5 }, (_, i) => ({ name: `${i + 1}.mp4`, relativePath: `Medias/${i + 1}.mp4`, path: `C:/travail/Medias/${i + 1}.mp4`, bytes: 512 })),
    }));
    bridge.handlers['ytdlp.download'] = download;
    mount(createElement(MediaDownloadPanel));
    await flush(25);
    await setValue(document.querySelector('#ytdlp-url') as HTMLInputElement, 'https://exemple.test/playlist');
    await setValue(document.querySelector('#ytdlp-kind') as HTMLSelectElement, 'video');
    await click(buttonByText('Afficher la playlist'));
    await flush(25);
    expect(document.body.textContent).toContain('Playlist : Playlist test');
    const boxes = Array.from(document.querySelectorAll('input[type="checkbox"][aria-label^="Sélectionner l’élément"]')) as HTMLInputElement[];
    expect(boxes).toHaveLength(7);
    for (const box of boxes) await click(box);
    await flush(10);
    expect(document.body.textContent).toContain('Sélection limitée à 5 éléments.');
    await click(buttonByText(/Télécharger la sélection \(5\/5\)/));
    await flush(30);
    expect(download).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://exemple.test/playlist', kind: 'video', items: [1, 2, 3, 4, 5],
    }));
    expect(document.body.textContent).toContain('5 fichier(s) enregistré(s) dans Medias');
  });
});
