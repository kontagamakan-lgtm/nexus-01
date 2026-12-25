import { useCallback, useEffect, useState } from 'react';
import { Box, CircleAlert, Download, Eye, History, LoaderCircle, Printer, Save, Upload } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import StudioViewer from './StudioViewer';
import type { ScultaPrintProfiles, ScultaStatus, ScultaStudioResult, SettingsView } from '../../lib/types';

const DEFAULT_CODE = 'piece = box(40, 20, 10)\n';

const FORMATS = ['glb', 'step', 'stl', '3mf', 'obj', 'svg', 'png'];
const smallButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';
const inputClass =
  'w-full rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm focus:border-neon/60 disabled:opacity-50';

function formatNumber(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  }
  if (Array.isArray(value)) return value.map((item) => formatNumber(item)).join(' × ');
  return '-';
}

export default function StudioPanel() {
  const { push } = useToast();
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [status, setStatus] = useState<ScultaStatus | null>(null);
  const [code, setCode] = useState(DEFAULT_CODE);
  const [result, setResult] = useState<ScultaStudioResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [format, setFormat] = useState('glb');
  const [exportPath, setExportPath] = useState('exports/piece.glb');
  const [lastExport, setLastExport] = useState<string | null>(null);
  const [title, setTitle] = useState('Piece Sculta');
  const [brainNote, setBrainNote] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<ScultaPrintProfiles | null>(null);
  const [printPrinter, setPrintPrinter] = useState('');
  const [printMaterial, setPrintMaterial] = useState('');
  const [printPath, setPrintPath] = useState('exports/piece_impression.3mf');
  const [printOrient, setPrintOrient] = useState(true);
  const [printNoThumbnail, setPrintNoThumbnail] = useState(false);
  const [printModifiers, setPrintModifiers] = useState('');
  const [printMessage, setPrintMessage] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [config, info] = await Promise.all([api.settings.get(), api.sculta.status()]);
      setSettings(config);
      setStatus(info);
      setPrintPrinter(config.scultaPrinter || '');
      setPrintMaterial(config.scultaMaterial || '');
      if (info.printToolsReady) {
        try {
          setProfiles(await api.sculta.printProfiles());
        } catch {
          setProfiles(null);
        }
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const run = async () => {
    if (busy) return;
    setBusy('run');
    setError(null);
    setBrainNote(null);
    try {
      const next = await api.sculta.studioRun({ code, view: 'quad', size: 640 });
      setResult(next);
      push('Script Sculta évalué.', 'success');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
    } finally {
      setBusy('');
    }
  };

  const checkpoint = async () => {
    if (busy) return;
    setBusy('tx');
    try {
      await api.sculta.studioTx({ action: 'checkpoint', tag: 'studio' });
      push('Point de reprise enregistré.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const restore = async () => {
    if (busy) return;
    setBusy('tx');
    try {
      const restored = await api.sculta.studioTx({ action: 'rollback', tag: 'studio' });
      if (restored.code) setCode(restored.code);
      push('Script restauré depuis le point de reprise.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const exportModel = async () => {
    if (busy) return;
    setBusy('export');
    setError(null);
    try {
      const exported = await api.sculta.studioExport({
        code,
        format,
        path: exportPath,
        view: 'quad',
        size: 512,
        previewDataUrl: result?.previewDataUrl || '',
        blueprintDataUrl: result?.blueprintDataUrl || '',
      });
      const note = exported.brain?.written ? ' · note Obsidian créée' : '';
      setLastExport(`Export ${exported.format.toUpperCase()} : ${exported.path} (${exported.bytes} octets)${note}`);
      push('Modèle exporté.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
    } finally {
      setBusy('');
    }
  };

  const remember = async () => {
    if (busy) return;
    setBusy('remember');
    setError(null);
    try {
      const saved = await api.sculta.studioRemember({
        code,
        title: title.trim() || 'Piece Sculta',
        format: 'sculta',
        path: exportPath,
        previewDataUrl: result?.previewDataUrl || '',
        blueprintDataUrl: result?.blueprintDataUrl || '',
      });
      setBrainNote(saved.brain?.path ? `Note enregistrée : ${saved.brain.path}` : 'Modèle enregistré.');
      push('Modèle enregistré dans le cerveau Obsidian.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
    } finally {
      setBusy('');
    }
  };

  const checkPrint = async () => {
    if (busy) return;
    setBusy('print-check');
    setPrintError(null);
    setPrintMessage(null);
    try {
      const checked = await api.sculta.printCheck({
        code,
        printer: printPrinter.trim() || undefined,
        material: printMaterial.trim() || undefined,
      });
      const swaps = checked.amsSwaps ? ` · ${checked.amsSwaps} changement(s) de matière` : '';
      const purge = checked.purgeGrams ? ` · purge ${checked.purgeGrams} g` : '';
      setPrintMessage(
        `Imprimabilité : ${checked.printable ? 'oui' : 'non'} · ${checked.printer || 'imprimante par défaut'} / ${checked.material || 'matière par défaut'}${swaps}${purge}`,
      );
      push(checked.printable ? 'Pièce imprimable.' : 'Des défauts d’impression ont été détectés.', checked.printable ? 'success' : 'error');
    } catch (err) {
      const message = errorMessage(err);
      setPrintError(message);
      push(message, 'error');
    } finally {
      setBusy('');
    }
  };

  const orientPrint = async () => {
    if (busy) return;
    setBusy('print-orient');
    setPrintError(null);
    setPrintMessage(null);
    try {
      const oriented = await api.sculta.printOrient({
        code,
        printer: printPrinter.trim() || undefined,
        material: printMaterial.trim() || undefined,
      });
      const bestScore = oriented.best && typeof oriented.best.score === 'number'
        ? ` · score ${formatNumber(oriented.best.score)}`
        : '';
      setPrintMessage(
        `Orientation automatique : ${oriented.rotatedFromInput ? 'rotation appliquée' : 'orientation initiale conservée'} · ${oriented.candidatesEvaluated ?? 0} candidat(s) évalué(s)${bestScore}`,
      );
      push('Orientation d’impression calculée.', 'success');
    } catch (err) {
      const message = errorMessage(err);
      setPrintError(message);
      push(message, 'error');
    } finally {
      setBusy('');
    }
  };

  const exportPrint = async () => {
    if (busy) return;
    setBusy('print-export');
    setPrintError(null);
    setPrintMessage(null);
    try {
      const modifiers = printModifiers
        .split(/[\s,;]+/)
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 20);
      const exported = await api.sculta.printExport({
        code,
        format: '3mf',
        path: printPath,
        printer: printPrinter.trim() || undefined,
        material: printMaterial.trim() || undefined,
        orient: printOrient,
        modifiers,
        noThumbnail: printNoThumbnail,
      });
      const colors = exported.colorSlots > 0
        ? ` · ${exported.colorSlots} couleur(s)${exported.multiColor ? ' multi-couleur' : ''}`
        : '';
      setPrintMessage(`Export 3MF : ${exported.path} (${exported.bytes} octets)${colors}`);
      push('Export 3MF terminé.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      const message = errorMessage(err);
      setPrintError(message);
      push(message, 'error');
    } finally {
      setBusy('');
    }
  };

  const installed = Boolean(status?.installed);
  const obsidianEnabled = Boolean(settings?.obsidianEnabled && settings?.obsidianVault);
  const parts = Object.entries(result?.parts || {});
  const printerChoices = profiles?.printers || [];
  const materialChoices = profiles?.materials || [];

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Box className="h-4 w-4 text-neon" aria-hidden="true" /> Atelier 3D Sculta
          </h2>
          <span
            role="status"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
              installed
                ? 'border-neon-lime/30 bg-neon-lime/10 text-neon-lime'
                : 'border-amber-400/30 bg-amber-400/10 text-amber-300'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${installed ? 'bg-neon-lime' : 'bg-amber-400'}`} aria-hidden="true" />
            {installed ? `CLI Sculta prête${status?.version ? ` (${status.version})` : ''}` : 'CLI Sculta absente'}
          </span>
        </div>
        <p className="text-sm text-ink-dim">
          Écrivez un script Sculta-Pipe, vérifiez la géométrie en mode strict et affichez un aperçu
          4 vues et un plan coté. Unité : {settings?.scultaUnit || 'mm'}. Les exports restent dans le
          dossier autorisé.
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-panel p-4">
          <label htmlFor="sculta-studio-code" className="mb-1 block text-xs font-semibold text-ink-dim">
            Script Sculta-Pipe
          </label>
          <textarea
            id="sculta-studio-code"
            rows={14}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            spellCheck={false}
            className="w-full rounded-xl border border-line bg-void px-3 py-2 font-mono text-xs leading-relaxed focus:border-neon/60"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void run()} disabled={Boolean(busy)} className={smallButton}>
              {busy === 'run' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
              Exécuter et prévisualiser
            </button>
            <button type="button" onClick={() => void checkpoint()} disabled={Boolean(busy) || !status?.enabled} className={smallButton}>
              <History className="h-3.5 w-3.5" aria-hidden="true" /> Point de reprise
            </button>
            <button type="button" onClick={() => void restore()} disabled={Boolean(busy) || !status?.enabled} className={smallButton}>
              <History className="h-3.5 w-3.5" aria-hidden="true" /> Restaurer le point
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
            </p>
          )}
        </section>

        <section className="space-y-4 rounded-2xl border border-line bg-panel p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-dim">Aperçu</h3>
          {result?.previewDataUrl ? (
            <img
              id="sculta-preview"
              src={result.previewDataUrl}
              alt="Aperçu 4 vues"
              className="w-full rounded-xl border border-line bg-void object-contain"
            />
          ) : (
            <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-xs text-ink-dim">
              Lancez « Exécuter et prévisualiser » pour afficher l’aperçu PNG.
            </p>
          )}
          {result?.blueprintDataUrl && (
            <div>
              <p className="mb-1 text-[11px] uppercase tracking-wider text-ink-dim">Plan coté</p>
              <img
                id="sculta-blueprint"
                src={result.blueprintDataUrl}
                alt="Plan coté"
                className="w-full rounded-xl border border-line bg-void object-contain"
              />
            </div>
          )}
          {result && (
            <dl className="grid gap-2 rounded-xl border border-line bg-panel-2 p-3 font-mono text-[11px] text-ink-dim sm:grid-cols-2">
              <div><dt className="text-[10px] uppercase tracking-wider">Unités</dt><dd className="text-ink">{result.unit}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-wider">Durée</dt><dd className="text-ink">{result.elapsedMs !== null ? `${Math.round(result.elapsedMs)} ms` : '-'}</dd></div>
              <div className="sm:col-span-2"><dt className="text-[10px] uppercase tracking-wider">Résumé</dt><dd className="break-words text-ink">{result.text || '-'}</dd></div>
            </dl>
          )}
          {result?.warnings?.length ? (
            <ul className="space-y-1 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
              {result.warnings.map((warning) => <li key={warning}>• {warning}</li>)}
            </ul>
          ) : null}
        </section>
      </div>

      <StudioViewer result={result} />

      {parts.length > 0 && (
        <section className="rounded-2xl border border-line bg-panel p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-dim">
            Pièces ({parts.length})
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {parts.map(([name, part]) => (
              <article key={name} className="rounded-xl border border-line bg-panel-2 p-3 text-xs">
                <p className="font-mono font-semibold text-neon">{name}</p>
                <p className="mt-1 text-ink-dim">
                  Étanche : <span className={part.watertight === true ? 'text-neon-lime' : 'text-rose-300'}>{part.watertight === true ? 'oui' : 'non'}</span>
                  {' · '}Arêtes non-manifold : {formatNumber(part.non_manifold_edges)}
                </p>
                <p className="text-ink-dim">Volume : {formatNumber(part.volume)} · Taille : {formatNumber(part.size ?? [part.bbox_max, part.bbox_min])}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {(status?.printInstalled || status?.printEnabled) && (
        <section className="rounded-2xl border border-line bg-panel p-4">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-dim">
              <Printer className="h-4 w-4 text-neon" aria-hidden="true" /> Impression 3D sculta-print
            </h3>
            <span
              role="status"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
                status?.printToolsReady
                  ? 'border-neon-lime/30 bg-neon-lime/10 text-neon-lime'
                  : 'border-amber-400/30 bg-amber-400/10 text-amber-300'
              }`}
            >
              {status?.printToolsReady
                ? `sculta-print prêt${status.printVersion ? ` (${status.printVersion})` : ''}`
                : status?.printEnabled
                  ? status.printInstalled ? 'Sculta et CLI requis' : 'sculta-print absente'
                  : 'module désactivé'}
            </span>
          </div>
          <p className="text-xs text-ink-dim">
            Profils d’imprimantes, contrôle d’imprimabilité, orientation automatique et export .3mf
            multi-couleur. Les couleurs viennent des appels mat("nom", color=(r,g,b)) du script ; les
            pièces modificateurs sont listées par leur nom. Les exports restent dans le dossier autorisé.
          </p>
          {!status?.printToolsReady ? (
            <p className="mt-2 rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs text-ink-dim">
              {status?.printEnabled
                ? 'Activez Sculta et installez la CLI sculta-print dans Paramètres pour utiliser l’impression 3D.'
                : 'Le module d’impression 3D est optionnel et désactivé : activez-le dans Paramètres > Sculta.'}
            </p>
          ) : (
            <>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sculta-print-printer" className="mb-1 block text-xs text-ink-dim">Imprimante</label>
                  {printerChoices.length > 0 ? (
                    <select
                      id="sculta-print-printer"
                      value={printPrinter}
                      onChange={(event) => setPrintPrinter(event.target.value)}
                      disabled={Boolean(busy)}
                      className={inputClass}
                    >
                      <option value="">(défaut CLI)</option>
                      {printPrinter && !printerChoices.some((row) => String(row.id || '') === printPrinter) && (
                        <option value={printPrinter}>{printPrinter}</option>
                      )}
                      {printerChoices.map((row) => {
                        const id = String(row.id || '');
                        const slots = Number(row.multi_material_slots);
                        const suffix = Number.isFinite(slots) && slots > 0 ? ` · ${slots} bobines` : '';
                        return <option key={id} value={id}>{String(row.name || id)}{suffix}</option>;
                      })}
                    </select>
                  ) : (
                    <input
                      id="sculta-print-printer"
                      type="text"
                      value={printPrinter}
                      onChange={(event) => setPrintPrinter(event.target.value)}
                      disabled={Boolean(busy)}
                      placeholder="ex. bambu_a1"
                      className={inputClass}
                    />
                  )}
                </div>
                <div>
                  <label htmlFor="sculta-print-material" className="mb-1 block text-xs text-ink-dim">Matière</label>
                  {materialChoices.length > 0 ? (
                    <select
                      id="sculta-print-material"
                      value={printMaterial}
                      onChange={(event) => setPrintMaterial(event.target.value)}
                      disabled={Boolean(busy)}
                      className={inputClass}
                    >
                      <option value="">(défaut CLI)</option>
                      {printMaterial && !materialChoices.some((row) => String(row.id || '') === printMaterial) && (
                        <option value={printMaterial}>{printMaterial}</option>
                      )}
                      {materialChoices.map((row) => (
                        <option key={String(row.id || '')} value={String(row.id || '')}>{String(row.name || row.id)}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="sculta-print-material"
                      type="text"
                      value={printMaterial}
                      onChange={(event) => setPrintMaterial(event.target.value)}
                      disabled={Boolean(busy)}
                      placeholder="ex. pla"
                      className={inputClass}
                    />
                  )}
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sculta-print-path" className="mb-1 block text-xs text-ink-dim">
                    Chemin du fichier .3mf dans le dossier autorisé
                  </label>
                  <input
                    id="sculta-print-path"
                    type="text"
                    value={printPath}
                    onChange={(event) => setPrintPath(event.target.value)}
                    spellCheck={false}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="sculta-print-modifiers" className="mb-1 block text-xs text-ink-dim">
                    Pièces modificateurs (noms séparés par des virgules)
                  </label>
                  <input
                    id="sculta-print-modifiers"
                    type="text"
                    value={printModifiers}
                    onChange={(event) => setPrintModifiers(event.target.value)}
                    placeholder="ex. logo, renfort"
                    spellCheck={false}
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-ink-dim">
                <label className="flex items-center gap-1.5">
                  <input
                    id="sculta-print-orient"
                    type="checkbox"
                    checked={printOrient}
                    onChange={(event) => setPrintOrient(event.target.checked)}
                    disabled={Boolean(busy)}
                    className="h-3.5 w-3.5 accent-cyan-400"
                  />
                  Orientation automatique
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    id="sculta-print-no-thumbnail"
                    type="checkbox"
                    checked={printNoThumbnail}
                    onChange={(event) => setPrintNoThumbnail(event.target.checked)}
                    disabled={Boolean(busy)}
                    className="h-3.5 w-3.5 accent-cyan-400"
                  />
                  Sans vignette de plateau
                </label>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button id="sculta-print-check" type="button" onClick={() => void checkPrint()} disabled={Boolean(busy)} className={smallButton}>
                  {busy === 'print-check' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                  Contrôler l’imprimabilité
                </button>
                <button id="sculta-print-orient-button" type="button" onClick={() => void orientPrint()} disabled={Boolean(busy)} className={smallButton}>
                  {busy === 'print-orient' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                  Orienter automatiquement
                </button>
                <button id="sculta-print-export" type="button" onClick={() => void exportPrint()} disabled={Boolean(busy)} className={smallButton}>
                  {busy === 'print-export' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
                  Exporter 3MF multi-couleur
                </button>
              </div>
            </>
          )}
          {printError && (
            <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {printError}
            </p>
          )}
          {printMessage && (
            <p role="status" className="mt-3 flex items-center gap-2 text-xs text-neon-lime">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" /> {printMessage}
            </p>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-line bg-panel p-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-dim">Export et mémoire</h3>
        <div className="grid gap-3 sm:grid-cols-[9rem_1fr_auto]">
          <div>
            <label htmlFor="sculta-studio-format" className="mb-1 block text-xs text-ink-dim">Format</label>
            <select
              id="sculta-studio-format"
              value={format}
              onChange={(event) => setFormat(event.target.value)}
              className={inputClass}
            >
              {FORMATS.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="sculta-studio-path" className="mb-1 block text-xs text-ink-dim">
              Chemin dans le dossier autorisé
            </label>
            <input
              id="sculta-studio-path"
              type="text"
              value={exportPath}
              onChange={(event) => setExportPath(event.target.value)}
              className={inputClass}
              spellCheck={false}
            />
          </div>
          <div className="flex items-end">
            <button type="button" onClick={() => void exportModel()} disabled={Boolean(busy)} className={smallButton}>
              {busy === 'export' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}
              Exporter le modèle
            </button>
          </div>
        </div>
        {lastExport && (
          <p role="status" className="mt-3 flex items-center gap-2 text-xs text-neon-lime">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" /> {lastExport}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <div className="min-w-[12rem] flex-1">
            <label htmlFor="sculta-studio-title" className="mb-1 block text-xs text-ink-dim">Titre du modèle</label>
            <input
              id="sculta-studio-title"
              type="text"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className={inputClass}
              maxLength={120}
            />
          </div>
          <button
            type="button"
            onClick={() => void remember()}
            disabled={Boolean(busy) || !obsidianEnabled}
            title={obsidianEnabled ? 'Enregistrer le script et l’aperçu dans 03_Modeles' : 'Activez le cerveau Obsidian dans Paramètres'}
            className={smallButton}
          >
            {busy === 'remember' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
            Enregistrer dans Obsidian
          </button>
        </div>
        {!obsidianEnabled && (
          <p className="mt-2 text-xs text-ink-dim">
            Le cerveau Obsidian est désactivé : activez-le dans Paramètres pour enregistrer les scripts,
            aperçus et notes dans 03_Modeles.
          </p>
        )}
        {brainNote && (
          <p role="status" className="mt-2 flex items-center gap-2 text-xs text-neon-lime">
            <Save className="h-3.5 w-3.5" aria-hidden="true" /> {brainNote}
          </p>
        )}
      </section>
    </div>
  );
}
