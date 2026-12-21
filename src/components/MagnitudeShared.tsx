import { pretty } from './magnitude-utils';

export const smallButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';
export const inputClass =
  'w-full rounded-lg border border-line bg-panel-2 px-3 py-2 font-mono text-xs focus:border-neon/60';

export function PreBlock({ value }: { value: unknown }) {
  const rendered = typeof value === 'string' ? value : pretty(value);
  if (!rendered) return null;
  return (
    <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-line bg-void/60 p-2.5 font-mono text-[11px] leading-relaxed text-ink-dim">
      {rendered}
    </pre>
  );
}
