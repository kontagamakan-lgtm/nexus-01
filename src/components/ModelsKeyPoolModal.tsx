import { LoaderCircle, Plus, Trash2, TriangleAlert } from 'lucide-react';
import Modal from './Modal';
import InfisicalPoolSync from './InfisicalPoolSync';
import { formatDate, KEY_STATE_LABELS } from '../lib/constants';
import { api } from '../lib/ipc';
import type { ModelKeyPoolSummary, ModelRow } from '../lib/types';

interface ModelsKeyPoolModalProps {
  model: ModelRow | null;
  pool: ModelKeyPoolSummary | null;
  input: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onInputChange: (value: string) => void;
  onAdd: () => void;
  onPoolAction: (action: (model: string) => Promise<ModelKeyPoolSummary>, message: string) => void | Promise<void>;
  onRefreshPool: (apiModel: string, summary: ModelKeyPoolSummary) => void | Promise<void>;
}

export default function ModelsKeyPoolModal({
  model,
  pool,
  input,
  busy,
  error,
  onClose,
  onInputChange,
  onAdd,
  onPoolAction,
  onRefreshPool,
}: ModelsKeyPoolModalProps) {
  return (
    <Modal
      open={model !== null}
      title={`Rotation de clés API : ${model?.name ?? 'modèle'}`}
      description={`Modèle API : ${model?.api_model ?? ''}. Les clés sont chiffrées sur ce disque et ne sont jamais réaffichées en clair.`}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2"
          >
            Fermer
          </button>
          <button
            type="button"
            onClick={() => void onPoolAction((apiModel) => api.keyPools.next(apiModel), 'Clé suivante activée.')}
            disabled={busy || !pool || pool.total < 2}
            className="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40"
          >
            Clé suivante
          </button>
          <button
            type="button"
            onClick={() => void onPoolAction((apiModel) => api.keyPools.reset(apiModel), 'États des clés réinitialisés.')}
            disabled={busy || !pool || pool.total === 0}
            className="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40"
          >
            Réinitialiser
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}
        <p className="text-xs text-ink-dim">
          Ajoutez jusqu’à 5 000 clés pour ce même modèle. La clé active reste utilisée jusqu’à épuisement ; en cas de 429 ou 402, NEXUS-01 passe automatiquement à la clé suivante. Un 401/403 marque la clé invalide. Si le pool est non vide, il remplace la clé principale pour ce modèle.
        </p>
        {pool && (
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ['Total', pool.total, 'text-ink'],
              ['Disponibles', pool.available, 'text-neon-lime'],
              ['Épuisées', pool.exhausted, 'text-amber-300'],
              ['Invalides', pool.invalid, 'text-rose-300'],
            ].map(([label, value, tone]) => (
              <div key={String(label)} className="rounded-lg border border-line bg-panel-2 px-2 py-2">
                <p className={`font-mono text-sm font-semibold ${tone}`}>{String(value)}</p>
                <p className="text-[11px] text-ink-dim">{String(label)}</p>
              </div>
            ))}
          </div>
        )}
        {pool?.activeHint && (
          <p className="font-mono text-[11px] text-ink-dim">Clé active : <span className="text-neon">{pool.activeHint}</span></p>
        )}
        <div>
          <label htmlFor="key-pool-input" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Ajouter des clés (une par ligne)
          </label>
          <textarea
            id="key-pool-input"
            value={input}
            onChange={(event) => onInputChange(event.target.value)}
            rows={4}
            spellCheck={false}
            placeholder="sk-…&#10;sk-…&#10;…"
            className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2 font-mono text-xs focus:border-neon/60"
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void onAdd()}
              disabled={busy || !input.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-neon px-3 py-2 text-xs font-semibold text-void transition hover:brightness-110 disabled:opacity-40"
            >
              {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              Ajouter les clés
            </button>
            <button
              type="button"
              onClick={() => void onPoolAction((apiModel) => api.keyPools.importCurrent(apiModel), 'Clé principale importée dans le pool.')}
              disabled={busy}
              className="rounded-lg border border-line px-3 py-2 text-xs text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              Importer la clé principale
            </button>
            <button
              type="button"
              onClick={() => void onPoolAction((apiModel) => api.keyPools.clear(apiModel), 'Pool de clés vidé.')}
              disabled={busy || !pool || pool.total === 0}
              className="rounded-lg border border-rose-500/30 px-3 py-2 text-xs text-rose-200 transition hover:bg-rose-500/10 disabled:opacity-40"
            >
              Vider le pool
            </button>
          </div>
        </div>
        {model && (
          <InfisicalPoolSync
            model={model.api_model}
            disabled={busy}
            onSynced={(summary) => void onRefreshPool(model.api_model, summary)}
          />
        )}
        {pool && pool.keys.length > 0 ? (
          <ul className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-panel-2 p-2">
            {pool.keys.map((row, index) => (
              <li key={row.id} className="flex items-center gap-2 rounded-lg bg-panel px-2.5 py-2 text-xs">
                <span className="min-w-0 flex-1">
                  <span className="font-mono text-ink">{row.hint || `Clé ${index + 1}`}</span>
                  {row.label && <span className="ml-2 text-ink-dim">{row.label}</span>}
                  <span className={`ml-2 font-mono text-[11px] ${
                    row.state === 'available' ? 'text-neon-lime' : row.state === 'invalid' ? 'text-rose-300' : 'text-amber-300'
                  }`}>
                    {KEY_STATE_LABELS[row.state] || row.state}
                  </span>
                  {row.state === 'exhausted' && row.cooldownUntil && (
                    <span className="ml-2 text-[11px] text-ink-dim">reprise {formatDate(row.cooldownUntil)}</span>
                  )}
                </span>
                <button
                  type="button"
                  aria-label={`Supprimer la clé ${row.hint || index + 1}`}
                  onClick={() => void onPoolAction((apiModel) => api.keyPools.removeKey(apiModel, row.id), 'Clé retirée du pool.')}
                  disabled={busy}
                  className="shrink-0 rounded-md border border-line p-1 text-ink-dim transition hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-line bg-panel-2/60 px-3 py-3 text-xs text-ink-dim">
            Aucune clé dans ce pool : la clé principale du fournisseur reste utilisée.
          </p>
        )}
      </div>
    </Modal>
  );
}
