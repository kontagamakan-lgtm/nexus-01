import { useCallback, useEffect, useState } from 'react';
import { Database, FileSearch, LoaderCircle, ScanText, Search } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { DocResult, DocStats, OcrStatus } from '../../lib/types';

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60';
}

export default function DocsPanel() {
  const { push } = useToast();
  const [stats, setStats] = useState<DocStats | null>(null);
  const [ocrStatus, setOcrStatus] = useState<OcrStatus | null>(null);
  const [buildPath, setBuildPath] = useState('.');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DocResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [ocrPath, setOcrPath] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [busy, setBusy] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [nextStats, nextOcr] = await Promise.all([api.documents.stats(), api.documents.ocrStatus()]);
      setStats(nextStats);
      setOcrStatus(nextOcr);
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

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Database className="h-4 w-4 text-neon" aria-hidden="true" /> Index documentaire local
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          Indexe les fichiers texte, PDF, DOCX et XLSX du dossier autorisé avec SQLite FTS5 (repli
          JSON si indisponible). Recherche plein texte locale par mots-clés.
        </p>
        {stats && (
          <p className="mb-3 font-mono text-xs text-ink-dim">
            Moteur : {stats.engine} · {stats.files} fichier(s) · {stats.chunks} fragment(s)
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
          Tesseract-OCR s’il est installé (variable NEXUS_TESSERACT ou chemin standard).
        </p>
        {ocrStatus && (
          <p className={`mb-3 rounded-lg border px-3 py-2 text-xs ${ocrStatus.available ? 'border-neon-lime/30 bg-neon-lime/5 text-neon-lime' : 'border-amber-400/30 bg-amber-400/10 text-amber-100'}`}>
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
            disabled={busy === 'ocr' || !ocrStatus?.available}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:bg-panel-2 disabled:opacity-40"
          >
            {busy === 'ocr' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ScanText className="h-4 w-4" aria-hidden="true" />}
            Lire l’image
          </button>
        </div>
        {ocrText && <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-panel-2 p-3 text-sm text-ink">{ocrText}</pre>}
      </section>
    </div>
  );
}
