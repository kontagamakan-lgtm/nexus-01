import { Box } from 'lucide-react';
import ModelViewer3D from '../model-viewer/ModelViewer3D';
import type { ScultaLibraryEntry } from '../../lib/types';

type ChatRecentCadProps = {
  cadItems: ScultaLibraryEntry[];
  viewerId: string;
  onToggle: (id: string) => void;
  domId: (base: string) => string;
  isMainConversation: boolean;
  conversationId: string;
  scultaUnit: string;
};

export default function ChatRecentCad({
  cadItems,
  viewerId,
  onToggle,
  domId,
  isMainConversation,
  conversationId,
  scultaUnit,
}: ChatRecentCadProps) {
  if (cadItems.length === 0) return null;
  return (
    <div className="border-t border-line px-3 py-2 sm:px-4">
      <p className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-dim">
        Créations 3D récentes
      </p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {cadItems.map((item) => {
          const open = viewerId === item.id;
          return (
            <div
              key={item.id}
              className="flex min-w-[13rem] max-w-[18rem] flex-col gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 py-2"
            >
              <div className="flex items-center gap-2">
                {item.previewDataUrl ? (
                  <img
                    src={item.previewDataUrl}
                    alt={`Aperçu de ${item.title}`}
                    className="h-10 w-10 shrink-0 rounded border border-line bg-void object-contain"
                  />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-line bg-void text-neon">
                    <Box className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{item.title}</p>
                  <p className="truncate font-mono text-[10px] text-ink-dim">
                    {item.format.toUpperCase()} · {item.path || 'sans fichier'}{item.brainPath ? ' · Obsidian' : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                id={domId(`chat-viewer-toggle-${item.id}`)}
                onClick={() => onToggle(item.id)}
                aria-expanded={open}
                aria-controls={domId('chat-viewer')}
                className="rounded-lg border border-line px-2 py-1 text-[11px] font-semibold text-neon transition hover:bg-panel"
              >
                {open ? 'Fermer le visualiseur 3D' : 'Ouvrir le visualiseur 3D'}
              </button>
            </div>
          );
        })}
      </div>
      {cadItems
        .filter((item) => item.id === viewerId)
        .map((item) => (
          <div key={item.id} className="mt-3">
            <ModelViewer3D
              key={item.id}
              idPrefix={isMainConversation ? 'chat' : `chat-${conversationId}`}
              source={null}
              parts={undefined}
              unit={scultaUnit}
              previewDataUrl={item.previewDataUrl}
              title={`Visualiseur 3D local · ${item.title}`}
            />
            <p className="mt-1 text-[11px] text-ink-dim">
              La bibliothèque conserve l’aperçu PNG/SVG, pas le maillage. Ouvrez le fichier exporté
              (.glb, .stl, .obj ou .3mf) pour l’afficher en 3D.
            </p>
          </div>
        ))}
    </div>
  );
}
