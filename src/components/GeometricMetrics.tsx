import type { GeometricMeasurement } from '../lib/types';

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '-';
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

function formatDimensions(dimensions: number[] | null): string {
  if (!dimensions || dimensions.length !== 3) return 'non mesurée';
  return dimensions.map(formatNumber).join(' × ');
}

interface Props {
  geometric?: GeometricMeasurement | null;
  compact?: boolean;
}

/** Tableau objectif des mesures Sculta pour un modèle : étanchéité, dimensions, défauts. */
export default function GeometricMetrics({ geometric, compact = false }: Props) {
  if (!geometric) return null;
  const defects = Array.isArray(geometric.defects) ? geometric.defects : [];
  const warnings = Array.isArray(geometric.warnings) ? geometric.warnings : [];
  const hasDefects = defects.length > 0 || warnings.length > 0;
  const parts = Array.isArray(geometric.dimensionsByPart) ? geometric.dimensionsByPart : [];
  return (
    <div
      className={`rounded-lg border border-line bg-void/50 ${compact ? 'p-2' : 'p-2.5'} text-xs`}
      data-geometric="true"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
        <span
          className={
            geometric.evaluated
              ? geometric.watertight
                ? 'text-neon-lime'
                : 'text-rose-300'
              : 'text-ink-dim'
          }
        >
          Étanche : {geometric.evaluated ? (geometric.watertight ? 'oui' : 'non') : 'non mesuré'}
        </span>
        <span className="text-ink-dim">
          Dimensions :{' '}
          <span className="text-ink">
            {geometric.dimensions
              ? `${formatDimensions(geometric.dimensions)} ${geometric.unit}`
              : 'non mesurée'}
          </span>
        </span>
        <span className={hasDefects ? 'text-amber-300' : 'text-neon-lime'}>
          Défauts : {defects.length + warnings.length}
        </span>
      </div>
      {geometric.targetDimensions && geometric.targetDimensions.length === 3 && (
        <p className="mt-1 font-mono text-[11px] text-ink-dim">
          Cible : {formatDimensions(geometric.targetDimensions)} {geometric.unit}
          {typeof geometric.dimensionError === 'number'
            ? ` · écart ${Math.round(geometric.dimensionError * 100)} %`
            : ''}
        </p>
      )}
      {parts.length > 1 && (
        <p className="mt-1 font-mono text-[11px] text-ink-dim">
          Pièces :{' '}
          {parts
            .map((part) => `${part.name} ${part.dimensions ? formatDimensions(part.dimensions) : 'non mesurée'}`)
            .join(' · ')}
        </p>
      )}
      {hasDefects && (
        <ul
          className={`mt-1.5 space-y-0.5 text-[11px] text-amber-200/90 ${
            compact ? 'max-h-24' : 'max-h-32'
          } overflow-y-auto`}
        >
          {defects.map((defect, index) => (
            <li key={`defect-${index}-${defect}`}>• {defect}</li>
          ))}
          {warnings
            .filter((warning) => !defects.includes(`Avertissement Sculta : ${warning}`))
            .map((warning, index) => (
              <li key={`warning-${index}-${warning}`}>• Avertissement Sculta : {warning}</li>
            ))}
        </ul>
      )}
    </div>
  );
}
