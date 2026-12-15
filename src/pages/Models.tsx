import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Boxes,
  KeyRound,
  LoaderCircle,
  Pencil,
  Plus,
  Power,
  SlidersHorizontal,
  Thermometer,
  Trash2,
  Trophy,
  TriangleAlert,
} from 'lucide-react';
import Modal, { ConfirmDialog } from '../components/Modal';
import { useToast } from '../components/toast-context';
import { CAT_LABELS, SPECIALTIES, STATUS_LABELS } from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import type { ModelRow, SettingsView, Specialty } from '../lib/types';

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-neon-lime/15 text-neon-lime border-neon-lime/30',
  inactive: 'bg-panel-2 text-ink-dim border-line',
  quarantine: 'bg-amber-400/15 text-amber-300 border-amber-400/30',
};

interface FormState {
  name: string;
  provider: string;
  api_model: string;
  specialty: Specialty;
  temperature: number;
}

const EMPTY_FORM: FormState = {
  name: '',
  provider: '',
  api_model: '',
  specialty: 'general',
  temperature: 0.4,
};

export default function Models() {
  const { push } = useToast();
  const [models, setModels] = useState<ModelRow[]>([]);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<ModelRow | 'new' | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ModelRow | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingWeights = useRef<Record<string, number>>({});

  const fetchAll = useCallback(async () => {
    const [list, config] = await Promise.all([api.models.list(), api.settings.get()]);
    return { list, config };
  }, []);

  const loadModels = useCallback(async () => {
    try {
      const { list, config } = await fetchAll();
      setModels(list);
      setSettings(config);
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [fetchAll, push]);

  useEffect(() => {
    let alive = true;
    fetchAll()
      .then(({ list, config }) => {
        if (!alive) return;
        setModels(list);
        setSettings(config);
      })
      .catch((err: unknown) => {
        if (alive) push(errorMessage(err), 'error');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [fetchAll, push]);

  const flushWeight = useCallback(
    (id: string) => {
      const weight = pendingWeights.current[id];
      delete pendingWeights.current[id];
      delete timers.current[id];
      if (weight === undefined) return;
      api.models
        .update(id, { weight })
        .then(() => window.dispatchEvent(new Event('nexus:refresh')))
        .catch((err) => push(errorMessage(err), 'error'));
    },
    [push],
  );

  useEffect(() => {
    const pendingTimers = timers.current;
    return () => {
      // Un reglage en attente est envoye avant de quitter la page, sinon il serait perdu.
      for (const id of Object.keys(pendingTimers)) {
        window.clearTimeout(pendingTimers[id]);
        flushWeight(id);
      }
    };
  }, [flushWeight]);

  const defaultProvider = () => {
    try {
      return new URL(settings?.baseUrl ?? '').hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  };

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, provider: defaultProvider() });
    setFormError(null);
    setEditing('new');
  };

  const openEdit = (model: ModelRow) => {
    setForm({
      name: model.name,
      provider: model.provider,
      api_model: model.api_model,
      specialty: model.specialty,
      temperature: model.temperature,
    });
    setFormError(null);
    setEditing(model);
  };

  const save = async () => {
    setFormError(null);
    if (!form.name.trim() || !form.provider.trim() || !form.api_model.trim()) {
      setFormError('Le nom, le fournisseur et l’identifiant du modèle sont obligatoires.');
      return;
    }
    setSaving(true);
    try {
      if (editing === 'new') {
        await api.models.create(form);
        push('Modèle ajouté.', 'success');
      } else if (editing) {
        await api.models.update(editing.id, form);
        push('Modèle mis à jour.', 'success');
      }
      setEditing(null);
      await loadModels();
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const changeWeight = (model: ModelRow, weight: number) => {
    setModels((list) => list.map((item) => (item.id === model.id ? { ...item, weight } : item)));
    pendingWeights.current[model.id] = weight;
    window.clearTimeout(timers.current[model.id]);
    timers.current[model.id] = window.setTimeout(() => flushWeight(model.id), 350);
  };

  const toggleStatus = async (model: ModelRow) => {
    const next = model.status === 'active' ? 'inactive' : 'active';
    setModels((list) =>
      list.map((item) => (item.id === model.id ? { ...item, status: next } : item)),
    );
    try {
      await api.models.update(model.id, { status: next });
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      push(errorMessage(err), 'error');
      void loadModels();
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await api.models.remove(deleting.id);
      push(`${deleting.name} supprimé.`, 'success');
      setDeleting(null);
      await loadModels();
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusyDelete(false);
    }
  };

  const activeCount = models.filter((m) => m.status === 'active').length;
  const ordered = [...models].sort((a, b) => Number(b.weight) - Number(a.weight));
  const topId = ordered.find((m) => m.status === 'active')?.id;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-dim">
          <span className="font-mono text-neon">{models.length}</span> modèle(s) enregistré(s) ·{' '}
          <span className="font-mono text-neon-lime">{activeCount}</span> actif(s)
        </p>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter un modèle
        </button>
      </div>

      {settings && !settings.hasKey && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1">
            Sans clé API, ces modèles ne peuvent pas répondre. Fournisseur actuel :{' '}
            <span className="font-mono text-xs">{settings.baseUrl}</span>
          </p>
          <Link
            to="/parametres"
            className="rounded-lg bg-amber-300 px-3 py-1.5 text-xs font-semibold text-void"
          >
            Paramètres
          </Link>
        </div>
      )}

      {settings && settings.expertMode !== false && (
        <p className="rounded-xl border border-line bg-panel-2 px-4 py-3 text-xs text-ink-dim">
          Mode expert : chaque modèle utilise sa température, y compris après une mutation
          d'Évolution. La valeur s'applique au prochain appel.
        </p>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <div key={index} className="h-60 animate-pulse rounded-2xl border border-line bg-panel" />
          ))}
        </div>
      ) : models.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-panel/50 px-6 py-16 text-center">
          <Boxes className="mb-4 h-10 w-10 text-neon/60" aria-hidden="true" />
          <p className="font-semibold">Pool de modèles vide</p>
          <p className="mt-1 max-w-sm text-sm text-ink-dim">
            Ajoutez un identifiant de modèle (par exemple gpt-4o-mini) pour commencer.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter un modèle
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ordered.map((model) => {
            const rate =
              model.tasks_completed > 0
                ? Math.round((model.successes / model.tasks_completed) * 100)
                : 0;
            return (
              <article
                key={model.id}
                className={`rounded-2xl border p-5 ${
                  model.status === 'active' ? 'border-line bg-panel' : 'border-line/60 bg-panel/60'
                }`}
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: model.color, boxShadow: `0 0 10px ${model.color}80` }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold leading-tight">{model.name}</p>
                      <p className="truncate font-mono text-[11px] text-ink-dim">
                        {model.provider} · {model.api_model}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] uppercase ${
                        STATUS_STYLES[model.status] ?? STATUS_STYLES.inactive
                      }`}
                    >
                      {STATUS_LABELS[model.status] ?? model.status}
                    </span>
                    {model.id === topId && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-neon/10 px-2 py-0.5 font-mono text-[11px] uppercase text-neon">
                        <Trophy className="h-2.5 w-2.5" aria-hidden="true" /> influence max
                      </span>
                    )}
                  </div>
                </div>

                <div className="mb-4 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-dim">
                  <span className="rounded-md bg-panel-2 px-2 py-0.5">
                    {CAT_LABELS[model.specialty] ?? model.specialty}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-panel-2 px-2 py-0.5">
                    <Thermometer className="h-3 w-3" aria-hidden="true" />
                    {Number(model.temperature).toFixed(2)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-panel-2 px-2 py-0.5">
                    <Activity className="h-3 w-3" aria-hidden="true" /> {rate} % retenue
                  </span>
                </div>

                <div className="mb-1.5 flex items-center justify-between font-mono text-[11px] text-ink-dim">
                  <label
                    htmlFor={`weight-${model.id}`}
                    className="inline-flex items-center gap-1.5"
                  >
                    <SlidersHorizontal className="h-3 w-3" aria-hidden="true" /> Poids
                  </label>
                  <span className="text-neon">{Number(model.weight).toFixed(2)}</span>
                </div>
                <input
                  id={`weight-${model.id}`}
                  type="range"
                  min={0.1}
                  max={3}
                  step={0.05}
                  value={model.weight}
                  onChange={(event) => changeWeight(model, Number.parseFloat(event.target.value))}
                  className="w-full"
                />

                <div className="my-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-panel-2 px-2 py-1.5">
                    <p className="font-mono text-sm font-semibold">{model.tasks_completed}</p>
                    <p className="text-[11px] text-ink-dim">tâches</p>
                  </div>
                  <div className="rounded-lg bg-panel-2 px-2 py-1.5">
                    <p className="font-mono text-sm font-semibold">{model.successes}</p>
                    <p className="text-[11px] text-ink-dim">retenues</p>
                  </div>
                  <div className="rounded-lg bg-panel-2 px-2 py-1.5">
                    <p className="font-mono text-sm font-semibold" style={{ color: model.color }}>
                      {(model.avg_score * 100).toFixed(0)}
                    </p>
                    <p className="text-[11px] text-ink-dim">score moy.</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleStatus(model)}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      model.status === 'active'
                        ? 'border-line text-ink-dim hover:border-rose-500/40 hover:text-rose-300'
                        : 'border-neon-lime/30 bg-neon-lime/10 text-neon-lime hover:brightness-110'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" aria-hidden="true" />
                    {model.status === 'active' ? 'Désactiver' : 'Activer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(model)}
                    className="rounded-lg border border-line p-2 text-ink-dim transition hover:text-ink"
                    aria-label={`Modifier ${model.name}`}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(model)}
                    className="rounded-lg border border-line p-2 text-ink-dim transition hover:border-rose-500/40 hover:text-rose-300"
                    aria-label={`Supprimer ${model.name}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={editing !== null}
        title={editing === 'new' ? 'Ajouter un modèle' : 'Modifier le modèle'}
        description={
          editing === 'new'
            ? 'Utilisez l’identifiant exact attendu par le fournisseur.'
            : 'Ces réglages s’appliquent au prochain appel.'
        }
        onClose={() => setEditing(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
            >
              {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {editing === 'new' ? 'Ajouter' : 'Enregistrer'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="model-name" className="mb-1.5 block text-xs font-semibold text-ink-dim">
              Nom affiché *
            </label>
            <input
              id="model-name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="ex. GPT-4o mini"
              className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="model-provider"
                className="mb-1.5 block text-xs font-semibold text-ink-dim"
              >
                Fournisseur *
              </label>
              <input
                id="model-provider"
                value={form.provider}
                onChange={(event) => setForm({ ...form, provider: event.target.value })}
                placeholder="ex. OpenAI"
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60"
              />
            </div>
            <div>
              <label
                htmlFor="model-api"
                className="mb-1.5 block text-xs font-semibold text-ink-dim"
              >
                Identifiant API *
              </label>
              <input
                id="model-api"
                value={form.api_model}
                onChange={(event) => setForm({ ...form, api_model: event.target.value })}
                placeholder="ex. gpt-4o-mini"
                spellCheck={false}
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm outline-none focus:border-neon/60"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="model-specialty"
                className="mb-1.5 block text-xs font-semibold text-ink-dim"
              >
                Spécialité
              </label>
              <select
                id="model-specialty"
                value={form.specialty}
                onChange={(event) =>
                  setForm({ ...form, specialty: event.target.value as Specialty })
                }
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60"
              >
                {SPECIALTIES.map((specialty) => (
                  <option key={specialty} value={specialty}>
                    {CAT_LABELS[specialty]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="model-temp"
                className="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink-dim"
              >
                <span>Température</span>
                <span className="font-mono text-neon">{form.temperature.toFixed(2)}</span>
              </label>
              <input
                id="model-temp"
                type="range"
                min={0.1}
                max={1.5}
                step={0.05}
                value={form.temperature}
                onChange={(event) =>
                  setForm({ ...form, temperature: Number.parseFloat(event.target.value) })
                }
                className="mt-3 w-full"
              />
              <p className="mt-1 text-[11px] text-ink-dim">
                Utilisée telle quelle en mode expert.
              </p>
            </div>
          </div>
          {formError && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {formError}
            </p>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title={`Supprimer ${deleting?.name ?? 'ce modèle'} ?`}
        message="Le modèle et ses statistiques seront retirés. L’historique des tâches reste intact."
        confirmLabel="Supprimer"
        busy={busyDelete}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
