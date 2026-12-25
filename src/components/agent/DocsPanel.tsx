import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Blocks, BookOpen, Camera, Database, Download, FileSearch, LoaderCircle, ScanText, Search } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import HexPanel from './HexPanel';
import MediaDownloadPanel from './MediaDownloadPanel';
import type { DocResult, DocStats, LibraryPackInfo, OcrStatus } from '../../lib/types';

const AffineBlockEditorPoc = lazy(() => import('./AffineBlockEditorPoc'));
const BlockSuiteEditorPoc = lazy(() => import('./BlockSuiteEditorPoc'));

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60';
}

export default function DocsPanel() {
  const { push } = useToast();
  const [stats, setStats] = useState<DocStats | null>(null);
  const [library, setLibrary] = useState<LibraryPackInfo | null>(null);
  const [ocrStatus, setOcrStatus] = useState<OcrStatus | null>(null);
  const [buildPath, setBuildPath] = useState('.');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DocResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [ocrPath, setOcrPath] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [captureTarget, setCaptureTarget] = useState<'current_monitor' | 'focused_window'>('current_monitor');
  const [blockSuiteOpen, setBlockSuiteOpen] = useState(false);
  const [busy, setBusy] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [nextStats, nextOcr, nextLibrary] = await Promise.all([
        api.documents.stats(),
        api.documents.ocrStatus(),
        api.library.list().catch(() => null),
      ]);
      setStats(nextStats);
      setOcrStatus(nextOcr);
      if (nextLibrary) setLibrary(nextLibrary);
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const build = async () => {
    setBusy('build');
    try {
      const result = await api.documents.build(buildPath.trim() || '.');
      await refresh();
      push(`Index construit : ${result.files} document(s), ${result.chunks} fragment(s), ${result.skipped} ignoré(s).`, 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const installLibrary = async () => {
    setBusy('library');
    try {
      const result = await api.library.install();
      await refresh();
      const indexed = result.index ? `${result.index.files} fichier(s) indexé(s)` : 'index non construit';
      const warn = result.warnings.length ? ` ${result.warnings.length} avertissement(s).` : '';
      push(`Bibliothèque installée : ${result.files} fichier(s), ${result.notes.length} note(s), ${indexed}.${warn}`, result.ok ? 'success' : 'info');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const search = async () => {
    if (!query.trim()) {
      push('Écrivez une recherche.', 'error');
      return;
    }
    setBusy('search');
    try {
      const rows = await api.documents.search(query.trim(), 10);
      setResults(rows);
      setSearched(true);
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const runOcr = async () => {
    if (!ocrPath.trim()) {
      push('Indiquez le chemin d’une image dans le dossier autorisé.', 'error');
      return;
    }
    setBusy('ocr');
    try {
      const result = await api.documents.ocr(ocrPath.trim());
      setOcrText(result.text || '(aucun texte détecté)');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const captureSnowShot = async () => {
    setBusy('snow-capture');
    try {
      const result = await api.documents.snowShotCapture(captureTarget);
      setOcrPath(result.relativePath || result.path || '');
      if (result.text) setOcrText(result.text);
      else if (result.ocrAvailable === false) setOcrText(result.hint || '(OCR Tesseract indisponible)');
      else setOcrText('(aucun texte détecté)');
      const hint = result.ocrAvailable === false && result.hint ? ` ${result.hint}` : '';
      push(`Capture Snow Shot enregistrée : ${result.relativePath || result.path}.${hint}`, result.ocrAvailable === false ? 'info' : 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const runSnowShotOcr = async () => {
    if (!ocrPath.trim()) {
      push('Indiquez le chemin d’une image dans le dossier autorisé.', 'error');
      return;
    }
    setBusy('snow-ocr');
    try {
      const result = await api.documents.snowShotOcr(ocrPath.trim(), 'text');
      setOcrText(result.text || '(aucun texte détecté)');
      push('OCR local Snow Shot terminé.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-6">
      {library && (
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <BookOpen className="h-4 w-4 text-neon" aria-hidden="true" /> Bibliothèque libre
          </h2>
          <p className="text-sm text-ink-dim">
            {library.title} : {library.cards.length} fiche(s) compacte(s) en français et {library.sources.length} source(s) anglaise(s)
            pour l’index documentaire. {library.license} · {library.attribution}
          </p>
          <p className="mt-2 break-all font-mono text-[11px] text-ink-dim">
            Commit {library.commit.slice(0, 12)} · {library.installed ? 'installée' : 'non installée'}
            {library.destination ? ` · ${library.destination}` : ' · choisissez d’abord un dossier autorisé'}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void installLibrary()}
              disabled={busy !== '' || !library.destination}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-neon/50 bg-neon/10 px-4 py-2 text-sm font-semibold text-neon transition hover:bg-neon/20 disabled:opacity-40"
            >
              {busy === 'library' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
              {library.installed ? 'Réinstaller fiches et index' : 'Installer fiches et index'}
            </button>
            <span className="text-xs text-ink-dim">Copie les fichiers dans le dossier autorisé, ajoute les notes au cerveau si Obsidian est activé, importe /ressource et construit l’index.</span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {library.cards.map((card) => (
              <article key={card.id} className="rounded-xl border border-line bg-panel-2 p-3">
                <p className="text-sm font-semibold text-ink">{card.title}</p>
                <p className="mt-1 text-xs text-ink-dim">{card.description}</p>
                <p className="mt-2 font-mono text-[11px] text-ink-dim">
                  {card.file}{typeof card.entries === 'number' && card.entries > 0 ? ` · ${card.entries} entrée(s)` : ''} · {card.chars} car.
                </p>
              </article>
            ))}
          </div>
          {library.sources.length > 0 && (
            <p className="mt-3 text-xs text-ink-dim">
              Sources indexables : {library.sources.map((source) => source.title).join(' · ')}
            </p>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Database className="h-4 w-4 text-neon" aria-hidden="true" /> Index documentaire local
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          Indexe les fichiers texte, PDF, DOCX et XLSX du dossier autorisé avec SQLite FTS5 (repli
          JSON si indisponible). Recherche plein texte locale par mots-clés.
        </p>
        {stats && (
          <p className="mb-3 break-words font-mono text-xs text-ink-dim">
            Moteur : {stats.engine} · {stats.files} fichier(s) · {stats.chunks} fragment(s)
            {typeof stats.links === 'number' ? ` · ${stats.links} lien(s)` : ''}
            {stats.updatedAt ? ` · mis à jour ${formatDate(stats.updatedAt)}` : ' · jamais construit'}
            {stats.root ? ` · ${stats.root}` : ''}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="docs-build-path" className="mb-1.5 block text-xs font-semibold text-ink-dim">Sous-dossier relatif au dossier autorisé</label>
            <input id="docs-build-path" value={buildPath} onChange={(event) => setBuildPath(event.target.value)} className={`${inputClass()} font-mono text-xs`} />
          </div>
          <button
            type="button"
            onClick={() => void build()}
            disabled={busy === 'build'}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
          >
            {busy === 'build' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileSearch className="h-4 w-4" aria-hidden="true" />}
            Construire l’index
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Search className="h-4 w-4 text-neon" aria-hidden="true" /> Recherche documentaire
        </h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            aria-label="Recherche documentaire"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void search();
            }}
            placeholder="Mots-clés…"
            className={`${inputClass()} min-w-0 flex-1`}
          />
          <button
            type="button"
            onClick={() => void search()}
            disabled={busy === 'search'}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:bg-panel-2 disabled:opacity-50"
          >
            {busy === 'search' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
            Chercher
          </button>
        </div>
        {searched && results.length === 0 && <p className="mt-3 text-sm text-ink-dim">Aucun résultat. Construisez l’index ou essayez d’autres mots.</p>}
        {results.length > 0 && (
          <ul className="mt-3 space-y-2">
            {results.map((row, index) => (
              <li key={`${row.path}-${row.chunk}-${index}`} className="rounded-xl border border-line bg-panel-2 p-3">
                <p className="text-sm font-semibold">{row.title}</p>
                <p className="break-all font-mono text-[11px] text-ink-dim">{row.path} · fragment {row.chunk} · score {row.score}</p>
                <p className="mt-1 text-xs text-ink">{row.snippet}</p>
                {(row.links?.length || 0) > 0 && (
                  <p className="mt-1 break-words text-[11px] text-ink-dim">Liens : {row.links?.map((link) => `${link.title} (${link.path})`).join(' · ')}</p>
                )}
                {(row.backlinks?.length || 0) > 0 && (
                  <p className="mt-1 break-words text-[11px] text-ink-dim">Rétroliens : {row.backlinks?.map((link) => link.title).join(' · ')}</p>
                )}
                {(row.related?.length || 0) > 0 && (
                  <p className="mt-1 break-words text-[11px] text-ink-dim">Documents proches : {row.related?.map((doc) => `${doc.title} (${Math.round(doc.score * 100)} %)`).join(' · ')}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <ScanText className="h-4 w-4 text-neon" aria-hidden="true" /> OCR (Tesseract)
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          L’extraction PDF, DOCX et XLSX fonctionne sans OCR via l’outil agent. L’OCR d’images utilise
          Tesseract-OCR par défaut s’il est installé (variable NEXUS_TESSERACT ou chemin standard).
          Snow Shot reste optionnel : sa capture et son OCR local complètent Tesseract, sans service en ligne.
        </p>
        {ocrStatus && (
          <p className={`mb-3 break-words rounded-lg border px-3 py-2 text-xs ${ocrStatus.available ? 'border-neon-lime/30 bg-neon-lime/5 text-neon-lime' : 'border-amber-400/30 bg-amber-400/10 text-amber-100'}`}>
            {ocrStatus.available ? `Tesseract disponible : ${ocrStatus.command} (langues ${ocrStatus.languages.join(', ')})` : ocrStatus.hint}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="ocr-path" className="mb-1.5 block text-xs font-semibold text-ink-dim">Image du dossier autorisé (png, jpg, bmp, tif, webp, gif)</label>
            <input id="ocr-path" value={ocrPath} onChange={(event) => setOcrPath(event.target.value)} placeholder="scan.png" className={`${inputClass()} font-mono text-xs`} />
          </div>
          <button
            type="button"
            onClick={() => void runOcr()}
            disabled={busy === 'ocr' || !ocrStatus?.available || busy !== ''}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:bg-panel-2 disabled:opacity-40"
          >
            {busy === 'ocr' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ScanText className="h-4 w-4" aria-hidden="true" />}
            Lire l’image
          </button>
        </div>
        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-line bg-panel-2/50 p-3 sm:flex-row sm:items-end">
          <div className="sm:w-52">
            <label htmlFor="snow-target" className="mb-1.5 block text-xs font-semibold text-ink-dim">Snow Shot (optionnel)</label>
            <select
              id="snow-target"
              value={captureTarget}
              onChange={(event) => setCaptureTarget(event.target.value === 'focused_window' ? 'focused_window' : 'current_monitor')}
              disabled={busy !== ''}
              className={`${inputClass()} font-sans`}
            >
              <option value="current_monitor">Écran principal</option>
              <option value="focused_window">Fenêtre active</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void captureSnowShot()}
              disabled={busy !== ''}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-neon/50 bg-neon/10 px-4 py-2 text-sm font-semibold text-neon transition hover:bg-neon/20 disabled:opacity-40"
            >
              {busy === 'snow-capture' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
              Capturer avec Snow Shot
            </button>
            <button
              type="button"
              onClick={() => void runSnowShotOcr()}
              disabled={busy !== ''}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              {busy === 'snow-ocr' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ScanText className="h-4 w-4" aria-hidden="true" />}
              OCR avec Snow Shot
            </button>
          </div>
          <span className="text-xs text-ink-dim sm:flex-1">
            Capture locale enregistrée dans Captures puis OCR Tesseract. L’OCR Snow Shot est un choix manuel, local seulement.
          </span>
        </div>
        {ocrText && <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-panel-2 p-3 text-sm text-ink">{ocrText}</pre>}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <FileSearch className="h-4 w-4 text-neon" aria-hidden="true" /> Éditeur de blocs local <span className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-dim">POC</span>
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          POC isolé inspiré de BlockSuite, chargé à la demande dans cet onglet. Blocs, tableaux Markdown, code, encadrés et LaTeX.
          Stockage scellé <span className="font-mono text-xs">affine-docs.json</span>, exports Markdown/HTML et impression PDF. Aucune dépendance lourde, aucun nouvel onglet ni outil.
        </p>
        <Suspense fallback={<p className="text-xs text-ink-dim">Chargement de l’éditeur de blocs…</p>}>
          <AffineBlockEditorPoc />
        </Suspense>
      </section>

      <section aria-labelledby="blocksuite-poc-heading" className="rounded-2xl border border-line bg-panel p-5">
        <h2 id="blocksuite-poc-heading" className="mb-1 flex flex-wrap items-center gap-2 text-sm font-semibold">
          <Blocks className="h-4 w-4 text-neon" aria-hidden="true" /> Éditeur BlockSuite <span className="rounded border border-neon/40 px-1.5 py-0.5 font-mono text-[10px] text-neon">POC séparé</span>
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          Vrai éditeur BlockSuite 0.22.4, isolé dans un module chargé à la demande et sans réseau. Il sert à mesurer le bundle, la CSP et l’accessibilité avant toute généralisation. Les données de ce POC restent en mémoire.
        </p>
        <button
          type="button"
          onClick={() => setBlockSuiteOpen((open) => !open)}
          aria-expanded={blockSuiteOpen}
          aria-controls="blocksuite-poc-panel"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-neon/50 bg-neon/10 px-4 py-2 text-sm font-semibold text-neon transition hover:bg-neon/20"
        >
          {blockSuiteOpen ? 'Fermer le POC BlockSuite' : 'Ouvrir le POC BlockSuite'}
        </button>
        {blockSuiteOpen && (
          <div id="blocksuite-poc-panel" className="mt-4">
            <Suspense fallback={<p className="text-xs text-ink-dim">Chargement du POC BlockSuite…</p>}>
              <BlockSuiteEditorPoc />
            </Suspense>
          </div>
        )}
      </section>

      <MediaDownloadPanel />

      <HexPanel />
    </div>
  );
}
