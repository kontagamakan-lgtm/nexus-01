import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Box, CircleAlert, LoaderCircle, Play, Pause, RotateCcw, Upload } from 'lucide-react';
import {
  buildViewerParts,
  modelFormatNote,
  MODEL_FILE_ACCEPT,
  readLocalModelFile,
  supportsWebGL2,
  validateLocalFile,
  type ViewerSourceInput,
} from '../../lib/model-viewer';
import type {
  ClipAxis,
  ViewerController,
  ViewerEngineChoice,
  ViewerState,
  ViewerView,
} from './types';

const VIEW_BUTTONS: { view: ViewerView; label: string }[] = [
  { view: 'front', label: 'Face' },
  { view: 'top', label: 'Dessus' },
  { view: 'right', label: 'Côté' },
  { view: 'iso', label: 'Isométrique' },
];

const ROTATE_BUTTONS: { label: string; title: string; azimuth: number; polar: number }[] = [
  { label: 'Gauche', title: 'Pivoter vers la gauche (clavier)', azimuth: -Math.PI / 12, polar: 0 },
  { label: 'Droite', title: 'Pivoter vers la droite (clavier)', azimuth: Math.PI / 12, polar: 0 },
  { label: 'Haut', title: 'Incliner vers le haut (clavier)', azimuth: 0, polar: -Math.PI / 18 },
  { label: 'Bas', title: 'Incliner vers le bas (clavier)', azimuth: 0, polar: Math.PI / 18 },
];

const actionButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';
const selectClass =
  'rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-xs text-ink focus:border-neon/60 disabled:opacity-40';

function initialViewerState(parts: ViewerState['parts'], format: ViewerState['format']): ViewerState {
  return {
    status: 'idle',
    engineChoice: 'webgl',
    actualEngine: '',
    engineLabel: '',
    parts,
    selectedPart: '',
    warnings: [],
    animationCount: 0,
    animationPlaying: false,
    edgesVisible: false,
    clippingEnabled: false,
    clippingAxis: 'x',
    clippingOffset: 0,
    error: '',
    format,
  };
}

export interface ModelViewer3DProps {
  idPrefix: string;
  source: ViewerSourceInput | null;
  parts?: Record<string, Record<string, unknown>>;
  unit?: string;
  previewDataUrl?: string;
  blueprintDataUrl?: string;
  title?: string;
}

export default function ModelViewer3D({
  idPrefix,
  source,
  parts,
  unit = 'mm',
  previewDataUrl = '',
  blueprintDataUrl = '',
  title = 'Visualiseur 3D local',
}: ModelViewer3DProps) {
  const [webglAvailable] = useState(() => supportsWebGL2());
  const [localSource, setLocalSource] = useState<ViewerSourceInput | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [engineChoice, setEngineChoice] = useState<ViewerEngineChoice>('webgl');
  const [viewer, setViewer] = useState<ViewerState>(() =>
    initialViewerState(buildViewerParts(parts, unit), source?.format ?? null),
  );
  const hostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<ViewerController | null>(null);
  const effectiveSource = localSource || source;
  const sourceFormat = effectiveSource?.format ?? null;
  const sourceName = effectiveSource?.name || '';

  useEffect(() => {
    if (!webglAvailable) {
      setViewer((current) => ({ ...current, status: 'fallback', error: '' }));
      return;
    }
    if (!effectiveSource) {
      setViewer((current) => ({
        ...current,
        status: 'idle',
        error: '',
        selectedPart: '',
        warnings: [],
        animationCount: 0,
        animationPlaying: false,
        edgesVisible: false,
        clippingEnabled: false,
        parts: buildViewerParts(parts, unit),
      }));
      return;
    }
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    setViewer((current) => ({
      ...current,
      status: 'loading',
      error: '',
      selectedPart: '',
      warnings: [],
      animationCount: 0,
      animationPlaying: false,
      edgesVisible: false,
      clippingEnabled: false,
      clippingAxis: 'x',
      clippingOffset: 0,
      format: effectiveSource.format,
      parts: buildViewerParts(parts, unit),
    }));
    const run = async () => {
      try {
        const engine = await import('./engine');
        if (cancelled) return;
        const controller = await engine.createViewerController({
          container: host,
          source: effectiveSource,
          parts,
          unit,
          engine: engineChoice,
          onState: (patch) => {
            if (!cancelled) setViewer((current) => ({ ...current, ...patch }));
          },
        });
        if (cancelled) {
          controller.dispose();
          return;
        }
        controllerRef.current = controller;
      } catch (err) {
        if (cancelled) return;
        setViewer((current) => ({
          ...current,
          status: 'error',
          error: err instanceof Error ? err.message : 'Lecture du modèle 3D impossible.',
        }));
      }
    };
    void run();
    return () => {
      cancelled = true;
      const controller = controllerRef.current;
      controllerRef.current = null;
      if (controller) controller.dispose();
      host.replaceChildren();
    };
  }, [effectiveSource, engineChoice, parts, unit, webglAvailable]);

  const onPickFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    setFileError(null);
    const check = validateLocalFile(file);
    if (check.error || !check.format) {
      setFileError(check.error || 'Fichier 3D invalide.');
      return;
    }
    try {
      const next = await readLocalModelFile(file);
      setLocalSource(next);
      setSelectedFileName(`${file.name} · ${Math.max(1, Math.round(file.size / 1024))} Ko`);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Lecture du fichier 3D impossible.');
    }
  };

  const ready = viewer.status === 'ready' && Boolean(controllerRef.current);
  const effectiveStatus = !webglAvailable ? 'fallback' : !effectiveSource ? 'idle' : viewer.status;
  const formatNote = useMemo(() => modelFormatNote(sourceFormat), [sourceFormat]);

  const previewFallback = (
    <>
      {previewDataUrl && (
        <img
          id={`${idPrefix}-viewer-fallback-preview`}
          src={previewDataUrl}
          alt="Aperçu PNG de repli"
          className="w-full max-w-xl rounded-xl border border-line bg-void object-contain"
        />
      )}
      {blueprintDataUrl && (
        <img
          id={`${idPrefix}-viewer-fallback-blueprint`}
          src={blueprintDataUrl}
          alt="Plan coté de repli"
          className="w-full max-w-xl rounded-xl border border-line bg-void object-contain"
        />
      )}
      {!previewDataUrl && !blueprintDataUrl && (
        <p className="text-xs text-ink-dim">Aucun aperçu PNG ou SVG disponible pour ce modèle.</p>
      )}
    </>
  );

  const call = (fn: (controller: ViewerController) => void) => {
    const controller = controllerRef.current;
    if (controller) fn(controller);
  };

  const setClip = (next: { enabled?: boolean; axis?: ClipAxis; offset?: number }) => {
    const enabled = next.enabled ?? viewer.clippingEnabled;
    const axis = next.axis ?? viewer.clippingAxis;
    const offset = next.offset ?? viewer.clippingOffset;
    setViewer((current) => ({ ...current, clippingEnabled: enabled, clippingAxis: axis, clippingOffset: offset }));
    call((controller) => controller.setClipping(enabled, axis, offset));
  };

  return (
    <section
      id={`${idPrefix}-viewer`}
      data-model-viewer="true"
      data-viewer-status={effectiveStatus}
      data-viewer-engine={viewer.actualEngine}
      data-viewer-animation-count={viewer.animationCount}
      data-viewer-animation-playing={viewer.animationPlaying ? 'true' : 'false'}
      className="space-y-3 rounded-2xl border border-line bg-panel p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-dim">
          <Box className="h-4 w-4 text-neon" aria-hidden="true" /> {title}
        </h3>
        <span className="rounded-lg border border-neon/25 bg-neon/[0.06] px-2.5 py-1 text-[11px] font-semibold text-neon">
          three.js local · chargé à la demande
        </span>
      </div>
      <p className="text-xs leading-relaxed text-ink-dim">
        Rotation, zoom, sélection des pièces et vues orthographiques. Sculta reste la source de vérité
        pour la géométrie, les mesures, les exports et l’impression. Aucun accès réseau.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor={`${idPrefix}-viewer-file`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" /> Ouvrir un fichier local
          </label>
          <input
            id={`${idPrefix}-viewer-file`}
            type="file"
            accept={MODEL_FILE_ACCEPT}
            onChange={(event) => void onPickFile(event)}
            className="sr-only"
          />
        </div>
        <p className="text-[11px] text-ink-dim">
          .glb, .stl, .obj ou .3mf · 16 Mo maximum · lu sur cet ordinateur
        </p>
      </div>
      {selectedFileName && (
        <p className="text-[11px] text-neon-lime" role="status">
          Fichier local : {selectedFileName}
        </p>
      )}
      {fileError && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {fileError}
        </p>
      )}
      <p className="text-[11px] text-ink-dim">
        {formatNote} Unité Sculta : {unit}.{sourceName ? ` Source : ${sourceName}.` : ''}
      </p>

      {!effectiveSource ? (
        <div data-viewer-fallback="source" className="space-y-2 rounded-xl border border-dashed border-line bg-void/50 p-4">
          <p className="text-xs text-ink-dim">
            Aucun maillage 3D disponible. Ouvrez un fichier déjà exporté (.glb, .stl, .obj ou .3mf)
            ou lancez une évaluation dans l’Atelier 3D pour obtenir un GLB temporaire.
          </p>
          {previewFallback}
        </div>
      ) : !webglAvailable ? (
        <div data-viewer-fallback="webgl2" role="status" className="space-y-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4">
          <p className="flex items-start gap-2 text-xs text-amber-100">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            WebGL 2 indisponible : le visualiseur 3D local est désactivé et le repli PNG/SVG Sculta est utilisé.
          </p>
          {previewFallback}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
            <div>
              <label htmlFor={`${idPrefix}-viewer-engine`} className="mb-1 block text-[11px] text-ink-dim">
                Moteur d’aperçu (non enregistré)
              </label>
              <select
                id={`${idPrefix}-viewer-engine`}
                value={engineChoice}
                onChange={(event) => setEngineChoice(event.target.value === 'webgpu' ? 'webgpu' : 'webgl')}
                className={selectClass}
              >
                <option value="webgl">WebGLRenderer WebGL 2 (recommandé)</option>
                <option value="webgpu">WebGPU + TSL (repli WebGL 2)</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-ink-dim">
                <input
                  id={`${idPrefix}-viewer-edges`}
                  type="checkbox"
                  checked={viewer.edgesVisible}
                  onChange={(event) => call((controller) => controller.setEdges(event.target.checked))}
                  disabled={!ready}
                  className="h-3.5 w-3.5 accent-cyan-400"
                />
                Arêtes
              </label>
              <label className="flex items-center gap-1.5 text-xs text-ink-dim">
                <input
                  id={`${idPrefix}-viewer-clipping`}
                  type="checkbox"
                  checked={viewer.clippingEnabled}
                  onChange={(event) => setClip({ enabled: event.target.checked })}
                  disabled={!ready}
                  className="h-3.5 w-3.5 accent-cyan-400"
                />
                Coupe visuelle
              </label>
              <select
                id={`${idPrefix}-viewer-clip-axis`}
                aria-label="Axe de coupe visuelle"
                value={viewer.clippingAxis}
                onChange={(event) => setClip({ axis: event.target.value === 'y' || event.target.value === 'z' ? event.target.value : 'x' })}
                disabled={!ready || !viewer.clippingEnabled}
                className={selectClass}
              >
                <option value="x">Axe X</option>
                <option value="y">Axe Y</option>
                <option value="z">Axe Z</option>
              </select>
              <label htmlFor={`${idPrefix}-viewer-clip-offset`} className="text-xs text-ink-dim">
                Position
              </label>
              <input
                id={`${idPrefix}-viewer-clip-offset`}
                type="range"
                min={-1}
                max={1}
                step={0.05}
                value={viewer.clippingOffset}
                onChange={(event) => setClip({ offset: Number(event.target.value) || 0 })}
                disabled={!ready || !viewer.clippingEnabled}
                className="w-24 accent-cyan-400"
              />
            </div>
            <button
              id={`${idPrefix}-viewer-animation`}
              type="button"
              onClick={() => call((controller) => controller.setAnimationPlaying(!viewer.animationPlaying))}
              disabled={!ready || viewer.animationCount === 0}
              className={actionButton}
              title={viewer.animationCount === 0 ? 'Aucune animation dans ce modèle' : 'Lire ou mettre en pause les animations du GLB'}
            >
              {viewer.animationPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
              {viewer.animationCount === 0 ? 'Aucune animation' : viewer.animationPlaying ? 'Mettre en pause' : 'Lire l’animation'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Vues orthographiques">
              {VIEW_BUTTONS.map((item) => (
                <button
                  key={item.view}
                  id={`${idPrefix}-viewer-view-${item.view}`}
                  type="button"
                  onClick={() => call((controller) => controller.setView(item.view))}
                  disabled={!ready}
                  className={actionButton}
                >
                  Vue {item.label}
                </button>
              ))}
              <button
                id={`${idPrefix}-viewer-reset`}
                type="button"
                onClick={() => call((controller) => controller.resetView())}
                disabled={!ready}
                className={actionButton}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Réinitialiser
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Rotation et zoom au clavier">
              {ROTATE_BUTTONS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  title={item.title}
                  aria-label={item.title}
                  onClick={() => call((controller) => controller.rotate(item.azimuth, item.polar))}
                  disabled={!ready}
                  className={actionButton}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                title="Zoom avant (clavier)"
                aria-label="Zoom avant (clavier)"
                onClick={() => call((controller) => controller.zoom(1.2))}
                disabled={!ready}
                className={actionButton}
              >
                Zoom +
              </button>
              <button
                type="button"
                title="Zoom arrière (clavier)"
                aria-label="Zoom arrière (clavier)"
                onClick={() => call((controller) => controller.zoom(1 / 1.2))}
                disabled={!ready}
                className={actionButton}
              >
                Zoom −
              </button>
            </div>
          </div>

          {viewer.status === 'error' ? (
            <div data-viewer-fallback="error" className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4">
              <p role="alert" className="flex items-start gap-2 text-xs text-rose-200">
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {viewer.error || 'Lecture du modèle 3D impossible.'}
              </p>
              {previewFallback}
            </div>
          ) : (
            <div
              ref={hostRef}
              data-viewer-canvas-host="true"
              className="relative h-80 w-full overflow-hidden rounded-xl border border-line bg-void sm:h-96"
            >
              {viewer.status === 'loading' && (
                <div role="status" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 bg-void/80 text-xs text-ink-dim">
                  <LoaderCircle className="h-4 w-4 animate-spin text-neon" aria-hidden="true" />
                  Chargement du visualiseur 3D local…
                </div>
              )}
            </div>
          )}

          {ready && (
            <p className="text-[11px] text-ink-dim" role="status">
              Moteur actif : {viewer.engineLabel || (engineChoice === 'webgpu' ? 'WebGPU + TSL' : 'WebGLRenderer WebGL 2')}.
              {viewer.animationCount > 0 ? ` ${viewer.animationCount} animation(s) disponible(s).` : ' Aucune animation.'}
            </p>
          )}
          {viewer.warnings.length > 0 && (
            <ul className="space-y-1 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
              {viewer.warnings.map((warning) => (
                <li key={warning}>• {warning}</li>
              ))}
            </ul>
          )}
        </>
      )}

      {viewer.parts.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-dim">
            Pièces et mesures Sculta ({viewer.parts.length})
          </h4>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {viewer.parts.map((part) => {
              const selected = viewer.selectedPart === part.name;
              return (
                <button
                  key={part.name}
                  type="button"
                  onClick={() => call((controller) => controller.selectPart(part.name, true))}
                  disabled={!ready}
                  aria-pressed={selected}
                  className={`rounded-xl border p-3 text-left text-xs transition disabled:cursor-not-allowed disabled:opacity-70 ${
                    selected ? 'border-amber-400/70 bg-amber-400/10' : 'border-line bg-panel-2 hover:border-neon/40'
                  }`}
                >
                  <span className="block font-mono font-semibold text-neon">{part.name}</span>
                  <span className="mt-1 block text-ink-dim">{part.defect}</span>
                  <span className="block text-ink-dim">{part.measure}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] leading-relaxed text-ink-dim">
            Les mesures, le volume et l’étanchéité viennent de Sculta. Le visualiseur ne calcule ni
            volume ni étanchéité. Les arêtes et la coupe sont des aides visuelles ; l’audit DFM réel
            reste sculta-print.
          </p>
        </div>
      )}

      {effectiveSource && webglAvailable && viewer.status === 'loading' && viewer.parts.length === 0 && previewDataUrl && (
        <p className="text-[11px] text-ink-dim">Aperçu PNG/SVG disponible ci-dessus pendant le chargement.</p>
      )}
    </section>
  );
}
