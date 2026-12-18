import { useCallback, useEffect, useState } from 'react';
import { CircleAlert, LoaderCircle, Plug, Save } from 'lucide-react';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import type { SettingsView } from '../lib/types';

const inputClass =
  'w-full rounded-lg border border-line bg-panel-2 px-3 py-2 font-mono text-xs outline-none focus:border-neon/60 disabled:opacity-50';
const smallButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';

const EXAMPLE = `[
  {
    "name": "exemple",
    "command": "node",
    "args": ["C:/outils/mon-serveur-mcp.js"],
    "enabled": true
  }
]`;

export default function McpPanel({
  onSettingsUpdated,
}: {
  onSettingsUpdated?: (settings: SettingsView) => void;
}) {
  const { push } = useToast();
  const [raw, setRaw] = useState('[]');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const config = await api.settings.get();
      setRaw(config.mcpServers || '[]');
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api.settings.save({ mcpServers: raw });
      setRaw(next.mcpServers || '[]');
      onSettingsUpdated?.(next);
      window.dispatchEvent(new Event('nexus:refresh'));
      push('Serveurs MCP enregistrés.', 'success');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Plug className="h-4 w-4 text-neon" aria-hidden="true" /> Serveurs MCP externes
        </h2>
      </div>
      <p className="mb-3 text-sm text-ink-dim">
        Configurez des serveurs MCP locaux (JSON) pour étendre l’agent avec des outils externes.
        Chaque serveur est lancé à la demande, sans shell. L’appel d’un outil MCP demande votre
        confirmation et figure dans le journal d’audit. Les fichiers .cmd et .bat sont refusés :
        utilisez un exécutable .exe ou node avec un script.
      </p>
      <label htmlFor="mcp-servers" className="mb-1 block text-xs font-semibold text-ink-dim">
        Configuration JSON des serveurs MCP (5 maximum)
      </label>
      <textarea
        id="mcp-servers"
        rows={7}
        value={raw}
        onChange={(event) => setRaw(event.target.value)}
        disabled={busy}
        spellCheck={false}
        placeholder={EXAMPLE}
        className={inputClass}
      />
      {error && (
        <p role="alert" className="mt-2 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void save()} disabled={busy} className={smallButton}>
          {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
          Enregistrer les serveurs MCP
        </button>
        <span className="text-xs text-ink-dim">
          Outils agent : <code className="font-mono">mcp_list_tools</code> et{' '}
          <code className="font-mono">mcp_call_tool</code>.
        </span>
      </div>
    </section>
  );
}
