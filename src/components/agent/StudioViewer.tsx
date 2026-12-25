import { useMemo } from 'react';
import ModelViewer3D from '../model-viewer/ModelViewer3D';
import type { ScultaStudioResult } from '../../lib/types';

export default function StudioViewer({ result }: { result: ScultaStudioResult | null }) {
  const source = useMemo(
    () =>
      result?.modelDataUrl
        ? { name: 'resultat-sculta.glb', format: 'glb' as const, dataUrl: result.modelDataUrl }
        : null,
    [result],
  );
  const viewerKey = result?.modelSha256 || (result?.modelDataUrl ? `glb-${result.modelDataUrl.length}` : 'studio-sans-glb');
  return (
    <div className="space-y-2">
      <ModelViewer3D
        key={viewerKey}
        idPrefix="studio"
        source={source}
        parts={result?.parts}
        unit={result?.unit || 'mm'}
        previewDataUrl={result?.previewDataUrl || ''}
        blueprintDataUrl={result?.blueprintDataUrl || ''}
      />
      {result && !result.modelDataUrl && (
        <p className="text-[11px] text-ink-dim">
          GLB temporaire indisponible pour cette évaluation : le repli PNG/SVG Sculta reste affiché.
          Vous pouvez aussi ouvrir un fichier exporté.
        </p>
      )}
      {result?.modelDataUrl && (
        <p className="text-[11px] text-ink-dim" data-studio-glb="true">
          GLB temporaire borné : {Math.max(1, Math.round((result.modelBytes || 0) / 1024))} Ko
          {result.modelSha256 ? ` · sha256 ${result.modelSha256.slice(0, 12)}…` : ''}
        </p>
      )}
    </div>
  );
}
