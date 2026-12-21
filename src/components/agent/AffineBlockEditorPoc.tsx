import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { Copy, Download, FilePlus2, Printer, Save, Trash2 } from 'lucide-react';
import { api, errorMessage } from '../../lib/ipc';
import type { AffineBlockType, AffineDocBlock, AffineDocMeta } from '../../lib/types-affine';
import {
  AFFINE_BLOCK_TYPES,
  BLOCK_TYPE_LABELS,
  blocksToHtml,
  blocksToMarkdown,
  markdownToBlocks,
  newBlock,
} from '../../lib/affine-markdown';

function fieldClass(): string {
  return 'w-full rounded-lg border border-line bg-panel px-2.5 py-1.5 text-sm focus:border-neon/60';
}

function downloadText(name: string, content: string, type: string): boolean {
  try {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

async function copyText(content: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(content);
    return true;
  } catch {
    return false;
  }
}

function titleFromMarkdown(fileName: string, markdown: string): string {
  const heading = markdown.match(/^\s*#\s+(.+)$/m);
  if (heading) return heading[1].trim().slice(0, 200);
  return String(fileName || 'Document importé').replace(/\.[^.]+$/, '').slice(0, 200);
}

export default function AffineBlockEditorPoc() {
  const [documents, setDocuments] = useState<AffineDocMeta[]>([]);
  const [docId, setDocId] = useState('');
  const [title, setTitle] = useState('Nouveau document');
  const [blocks, setBlocks] = useState<AffineDocBlock[]>([newBlock('paragraph', '')]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const loadDoc = useCallback(async (id: string) => {
    setBusy(true);
    try {
      const doc = await api.affineDocs.get(id);
      setDocId(doc.id);
      setTitle(doc.title);
      setBlocks(doc.blocks.length > 0 ? doc.blocks : [newBlock('paragraph', '')]);
      setStatus(`Document « ${doc.title} » chargé.`);
    } catch (err) {
      setStatus(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }, []);

  const refreshList = useCallback(async () => {
    try {
      const list = await api.affineDocs.list();
      setDocuments(list.documents);
      return list.documents;
    } catch (err) {
      setStatus(errorMessage(err));
      return [];
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const list = await api.affineDocs.list();
        if (!alive) return;
        setDocuments(list.documents);
        if (list.documents[0]) {
          const doc = await api.affineDocs.get(list.documents[0].id);
          if (!alive) return;
          setDocId(doc.id);
          setTitle(doc.title);
          setBlocks(doc.blocks.length > 0 ? doc.blocks : [newBlock('paragraph', '')]);
        }
      } catch (err) {
        if (alive) setStatus(errorMessage(err));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const startNew = () => {
    setDocId('');
    setTitle('Nouveau document');
    setBlocks([newBlock('paragraph', '')]);
    setStatus('Nouveau document local. Enregistrez-le pour le conserver.');
  };

  const updateBlock = (id: string, patch: Partial<AffineDocBlock>) => {
    setBlocks((current) => current.map((block) => (block.id === id ? { ...block, ...patch } : block)));
  };

  const addBlock = (type: AffineBlockType) => {
    setBlocks((current) => [...current, newBlock(type, '')]);
  };

  const removeBlock = (id: string) => {
    setBlocks((current) => (current.length <= 1 ? [newBlock('paragraph', '')] : current.filter((block) => block.id !== id)));
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    setBlocks((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const saveDoc = async () => {
    setBusy(true);
    try {
      const saved = await api.affineDocs.save({ ...(docId ? { id: docId } : {}), title, blocks });
      setDocId(saved.id);
      setTitle(saved.title);
      setBlocks(saved.blocks);
      await refreshList();
      setStatus(`Document « ${saved.title} » enregistré dans l’artefact scellé.`);
    } catch (err) {
      setStatus(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const deleteDoc = async () => {
    if (!docId) {
      startNew();
      return;
    }
    setBusy(true);
    try {
      await api.affineDocs.remove(docId);
      const list = await refreshList();
      if (list[0]) {
        const doc = await api.affineDocs.get(list[0].id);
        setDocId(doc.id);
        setTitle(doc.title);
        setBlocks(doc.blocks.length > 0 ? doc.blocks : [newBlock('paragraph', '')]);
      } else {
        setDocId('');
        setTitle('Nouveau document');
        setBlocks([newBlock('paragraph', '')]);
      }
      setStatus('Document supprimé.');
    } catch (err) {
      setStatus(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const importMarkdownText = (markdown: string, fileName = 'Document importé') => {
    const parsed = markdownToBlocks(markdown);
    if (!String(markdown || '').trim()) {
      setStatus('Le Markdown importé est vide.');
      return;
    }
    setBlocks(parsed);
    if (!docId || title === 'Nouveau document') setTitle(titleFromMarkdown(fileName, markdown));
    setPasteText('');
    setPasteOpen(false);
    setStatus(`${parsed.length} bloc(s) importé(s) depuis le Markdown. Enregistrez pour conserver.`);
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importMarkdownText(text, file.name);
    } catch {
      setStatus('Lecture du fichier Markdown impossible.');
    } finally {
      event.target.value = '';
    }
  };

  const exportMarkdown = async () => {
    const markdown = blocksToMarkdown(blocks);
    const name = `${(title || 'document').replace(/[^a-z0-9À-ÿ_-]+/gi, '-').slice(0, 60) || 'document'}.md`;
    const saved = downloadText(name, markdown, 'text/markdown;charset=utf-8');
    if (saved) {
      setStatus('Export Markdown téléchargé.');
      return;
    }
    const copied = await copyText(markdown);
    setStatus(copied ? 'Export Markdown copié dans le presse-papiers.' : 'Export Markdown indisponible dans cet environnement.');
  };

  const exportHtml = async () => {
    const html = blocksToHtml(blocks, title);
    const name = `${(title || 'document').replace(/[^a-z0-9À-ÿ_-]+/gi, '-').slice(0, 60) || 'document'}.html`;
    const saved = downloadText(name, html, 'text/html;charset=utf-8');
    if (saved) {
      setStatus('Export HTML téléchargé.');
      return;
    }
    const copied = await copyText(html);
    setStatus(copied ? 'Export HTML copié dans le presse-papiers.' : 'Export HTML indisponible dans cet environnement.');
  };

  const printPdf = () => {
    try {
      window.print();
      setStatus('Impression ou PDF lancé depuis le dialogue du système.');
    } catch {
      setStatus('Impression indisponible dans cet environnement.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="affine-doc-title" className="mb-1 block text-xs font-semibold text-ink-dim">Titre du document</label>
          <input
            id="affine-doc-title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={busy}
            maxLength={200}
            className={fieldClass()}
          />
        </div>
        <button type="button" onClick={startNew} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-panel-2 disabled:opacity-40">
          <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" /> Nouveau
        </button>
        <button type="button" onClick={() => void saveDoc()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-neon px-3 py-2 text-xs font-semibold text-void disabled:opacity-40">
          <Save className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer
        </button>
        <button type="button" onClick={() => void deleteDoc()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink-dim hover:bg-panel-2 disabled:opacity-40">
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer
        </button>
      </div>

      {documents.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Documents locaux">
          {documents.map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => void loadDoc(doc.id)}
              disabled={busy}
              aria-pressed={doc.id === docId}
              className={`rounded-lg border px-2.5 py-1 text-xs ${doc.id === docId ? 'border-neon/60 bg-neon/10 text-neon' : 'border-line text-ink-dim hover:text-ink'}`}
            >
              {doc.title} ({doc.blocks})
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label htmlFor="affine-add-block" className="mb-1 block text-xs font-semibold text-ink-dim">Ajouter un bloc</label>
          <select
            id="affine-add-block"
            defaultValue="paragraph"
            onChange={(event) => {
              const value = event.target.value as AffineBlockType;
              if (AFFINE_BLOCK_TYPES.includes(value)) addBlock(value);
              event.target.value = 'paragraph';
            }}
            disabled={busy}
            className={fieldClass()}
          >
            {AFFINE_BLOCK_TYPES.map((type) => <option key={type} value={type}>{BLOCK_TYPE_LABELS[type]}</option>)}
          </select>
        </div>
        <button type="button" onClick={() => setPasteOpen((open) => !open)} disabled={busy} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-panel-2 disabled:opacity-40">
          Importer du Markdown
        </button>
        <label className="inline-flex cursor-pointer items-center rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-panel-2">
          Fichier Markdown
          <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" aria-label="Importer un fichier Markdown" onChange={(event) => void onFile(event)} disabled={busy} className="sr-only" />
        </label>
        <button type="button" onClick={() => void exportMarkdown()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-panel-2 disabled:opacity-40">
          <Download className="h-3.5 w-3.5" aria-hidden="true" /> Exporter Markdown
        </button>
        <button type="button" onClick={() => void exportHtml()} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-panel-2 disabled:opacity-40">
          <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Exporter HTML
        </button>
        <button type="button" onClick={printPdf} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-panel-2 disabled:opacity-40">
          <Printer className="h-3.5 w-3.5" aria-hidden="true" /> Imprimer / PDF
        </button>
      </div>

      {pasteOpen && (
        <div className="space-y-2 rounded-lg border border-line bg-panel-2/50 p-3">
          <label htmlFor="affine-paste-markdown" className="block text-xs font-semibold text-ink-dim">Markdown à importer</label>
          <textarea
            id="affine-paste-markdown"
            value={pasteText}
            onChange={(event) => setPasteText(event.target.value)}
            rows={5}
            className={`${fieldClass()} font-mono text-xs`}
            placeholder="# Titre&#10;&#10;Texte…"
          />
          <button type="button" onClick={() => importMarkdownText(pasteText)} disabled={busy} className="rounded-lg border border-neon/50 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon disabled:opacity-40">
            Importer le Markdown collé
          </button>
        </div>
      )}

      <ol className="space-y-2">
        {blocks.map((block, index) => (
          <li key={block.id} className="rounded-lg border border-line bg-panel-2/40 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label={`Type du bloc ${index + 1}`}
                value={block.type}
                onChange={(event) => updateBlock(block.id, { type: event.target.value as AffineBlockType })}
                disabled={busy}
                className="rounded-lg border border-line bg-panel px-2 py-1 text-xs"
              >
                {AFFINE_BLOCK_TYPES.map((type) => <option key={type} value={type}>{BLOCK_TYPE_LABELS[type]}</option>)}
              </select>
              {block.type === 'code' && (
                <input
                  aria-label={`Langage du bloc ${index + 1}`}
                  value={block.language || ''}
                  onChange={(event) => updateBlock(block.id, { language: event.target.value })}
                  placeholder="langage"
                  disabled={busy}
                  className="w-28 rounded-lg border border-line bg-panel px-2 py-1 text-xs"
                />
              )}
              <span className="ml-auto flex gap-1">
                <button type="button" onClick={() => moveBlock(index, -1)} disabled={busy || index === 0} aria-label={`Monter le bloc ${index + 1}`} className="rounded border border-line px-1.5 py-0.5 text-[11px] text-ink-dim disabled:opacity-30">↑</button>
                <button type="button" onClick={() => moveBlock(index, 1)} disabled={busy || index === blocks.length - 1} aria-label={`Descendre le bloc ${index + 1}`} className="rounded border border-line px-1.5 py-0.5 text-[11px] text-ink-dim disabled:opacity-30">↓</button>
                <button type="button" onClick={() => removeBlock(block.id)} disabled={busy} aria-label={`Supprimer le bloc ${index + 1}`} className="rounded border border-line px-1.5 py-0.5 text-[11px] text-ink-dim disabled:opacity-30">×</button>
              </span>
            </div>
            {block.type === 'divider' ? (
              <hr className="my-2 border-line" />
            ) : block.type === 'image' ? (
              <div className="mt-2 space-y-1.5">
                {/^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(block.text) ? (
                  <img src={block.text} alt={`Image du bloc ${index + 1}`} className="max-h-56 rounded border border-line" />
                ) : (
                  <p className="text-xs text-ink-dim">Collez une data URL d’image locale (PNG, JPEG, GIF ou WebP).</p>
                )}
                <textarea
                  aria-label={`Texte du bloc ${index + 1}`}
                  value={block.text}
                  onChange={(event) => updateBlock(block.id, { text: event.target.value })}
                  rows={2}
                  className={`${fieldClass()} break-all font-mono text-xs`}
                  placeholder="data:image/png;base64,…"
                />
              </div>
            ) : (
              <textarea
                aria-label={`Texte du bloc ${index + 1}`}
                value={block.text}
                onChange={(event) => updateBlock(block.id, { text: event.target.value })}
                rows={block.type === 'table' || block.type === 'code' || block.type === 'list' || block.type === 'ordered' ? 4 : 2}
                className={`mt-2 ${fieldClass()} ${['code', 'table', 'latex'].includes(block.type) ? 'font-mono text-xs' : ''}`}
                placeholder={block.type === 'callout' ? 'Encadré : point clé, avertissement…' : block.type === 'table' ? '| Colonne A | Colonne B |\n| --- | --- |\n| Valeur | Valeur |' : block.type === 'latex' ? 'E = mc^2' : 'Texte du bloc…'}
              />
            )}
          </li>
        ))}
      </ol>

      {status && <p role="status" className="text-xs text-neon">{status}</p>}
    </div>
  );
}
