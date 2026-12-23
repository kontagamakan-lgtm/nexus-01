import { File, FolderOpen, Package, X } from 'lucide-react';
import type { ChatAttachment } from '../lib/types';

function KindIcon({ kind }: { kind: ChatAttachment['kind'] }) {
  if (kind === 'folder') return <FolderOpen className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />;
  if (kind === 'software') return <Package className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />;
  return <File className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />;
}

export function PendingAttachments({
  items,
  disabled,
  onRemove,
}: {
  items: ChatAttachment[];
  disabled: boolean;
  onRemove: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="Pièces jointes prêtes à envoyer" className="mb-2 flex flex-wrap gap-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-neon/30 bg-neon/[0.06] px-2 py-1.5 text-xs"
        >
          <KindIcon kind={item.kind} />
          <span className="min-w-0">
            <span className="block max-w-[14rem] truncate font-semibold" title={item.path || item.name}>
              {item.name}
            </span>
            {item.label && (
              <span className="block max-w-[14rem] truncate font-mono text-[10px] text-ink-dim">
                {item.label}
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            disabled={disabled}
            aria-label={`Retirer ${item.name}`}
            title="Retirer la pièce jointe"
            className="ml-1 rounded p-1 text-ink-dim transition hover:bg-panel hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function MessageAttachments({ items }: { items: ChatAttachment[] }) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="Pièces jointes du message" className="mt-1.5 flex flex-wrap justify-end gap-1.5">
      {items.map((item) => (
        <li
          key={item.id || `${item.kind}-${item.name}`}
          title={item.path || item.name}
          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2 py-1 text-left text-[11px] text-ink-dim"
        >
          <KindIcon kind={item.kind} />
          <span className="max-w-[14rem] truncate font-semibold text-ink">{item.name}</span>
          {item.label && <span className="max-w-[10rem] truncate font-mono text-[10px]">{item.label}</span>}
        </li>
      ))}
    </ul>
  );
}
