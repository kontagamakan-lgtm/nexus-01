import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Frame = {
  url: string;
  parent?: unknown;
  isDestroyed?: () => boolean;
};

type FrameEvent = {
  senderFrame?: Frame | null;
  sender?: { mainFrame?: Frame };
};

const require = createRequire(import.meta.url);
const { isTrustedIpcFrame } = require('../electron/ipc-guard.cjs') as {
  isTrustedIpcFrame: (event: FrameEvent | null, options?: { devUrl?: string }) => boolean;
};
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const indexUrl = pathToFileURL(path.join(root, 'dist', 'index.html')).href;

function frameEvent(url: string): { frame: Frame; event: FrameEvent } {
  const frame: Frame = { url, parent: null, isDestroyed: () => false };
  return { frame, event: { senderFrame: frame, sender: { mainFrame: frame } } };
}

describe('garde IPC senderFrame', () => {
  it('accepte la frame principale de l’interface locale', () => {
    const { event } = frameEvent(`${indexUrl}#/chat`);
    expect(isTrustedIpcFrame(event)).toBe(true);
    expect(isTrustedIpcFrame(event, { devUrl: 'http://127.0.0.1:5173' })).toBe(true);
  });

  it('refuse une frame absente, imbriquée ou chargée hors de l’application', () => {
    expect(isTrustedIpcFrame(null)).toBe(false);
    expect(isTrustedIpcFrame({})).toBe(false);

    const nested = frameEvent(indexUrl);
    expect(
      isTrustedIpcFrame(
        { senderFrame: { ...nested.frame, parent: {} }, sender: nested.event.sender },
        {},
      ),
    ).toBe(false);
    expect(
      isTrustedIpcFrame(
        { senderFrame: nested.frame, sender: { mainFrame: { ...nested.frame } } },
        {},
      ),
    ).toBe(false);

    expect(isTrustedIpcFrame(frameEvent('file:///C:/Windows/win.ini').event)).toBe(false);
    const other = frameEvent('https://exemple.test/');
    expect(isTrustedIpcFrame(other.event)).toBe(false);
    expect(isTrustedIpcFrame(other.event, { devUrl: 'http://127.0.0.1:5173' })).toBe(false);

    const dev = frameEvent('http://127.0.0.1:5173/#/console');
    expect(isTrustedIpcFrame(dev.event, { devUrl: 'http://127.0.0.1:5173' })).toBe(true);
    expect(isTrustedIpcFrame(dev.event, { devUrl: 'http://localhost:5173' })).toBe(false);
  });
});
