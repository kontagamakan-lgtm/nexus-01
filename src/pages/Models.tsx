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
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Thermometer,
  Trash2,
  Trophy,
  TriangleAlert,
} from 'lucide-react';
import Modal, { ConfirmDialog } from '../components/Modal';
import InfisicalPoolSync from '../components/InfisicalPoolSync'; import ModelCapabilities from '../components/ModelCapabilities';
import { useToast } from '../components/toast-context';
import { CAT_LABELS, formatDate, KEY_STATE_LABELS, SPECIALTIES, STATUS_LABELS } from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import type { ModelKeyPoolSummary, ModelRow, ModelSyncStatus, ProviderCatalog, SettingsView, Specialty } from '../lib/types';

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
  const [trioBusy, setTrioBusy] = useState(false);
  const [freeBusy, setFreeBusy] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncStatus, setSyncStatus] = useState<ModelSyncStatus | null>(null);
  const [pools, setPools] = useState<Record<string, ModelKeyPoolSummary>>({});
  const [catalog, setCatalog] = useState<ProviderCatalog | null>(null);
  const [keyModel, setKeyModel] = useState<ModelRow | null>(null);
  const [keyPool, setKeyPool] = useState<ModelKeyPoolSummary | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const timers = useRef<Record<string, number>>({});
  const pendingWeights = useRef<Record<string, number>>({});

  const poolMap = (rows: ModelKeyPoolSummary[] | unknown): Record<string, ModelKeyPoolSummary> => {
    const map: Record<string, ModelKeyPoolSummary> = {};
    for (const row of Array.isArray(rows) ? rows : []) {
      if (row?.model) map[String(row.model).toLowerCase()] = row;
    }
    return map;
  };

  const fetchAll = useCallback(async () => {
    const [list, config, lastSync, poolList, catalogState] = await Promise.all([
      api.models.list(),
      api.settings.get(),
      api.models.syncStatus(),
      api.keyPools.list().catch(() => []),
      api.providers.catalog().catch(() => null),
    ]);
    return { list, config, lastSync, poolList, catalogState };
  }, []);

  const applyFetch = useCallback(
    (result: Awaited<ReturnType<typeof fetchAll>>) => {
      setModels(result.list);
      setSettings(result.config);
      setSyncStatus(result.lastSync);
      setPools(poolMap(result.poolList));
      if (result.catalogState?.providers) setCatalog(result.catalogState);
    },
    [],
  );

  const loadModels = useCallback(async () => {
    try {
      applyFetch(await fetchAll());
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [applyFetch, fetchAll, push]);

  useEffect(() => {
    let alive = true;
    fetchAll()
      .then((result) => {
        if (!alive) return;
        applyFetch(result);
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
  }, [applyFetch, fetchAll, push]);

  useEffect(() => {
    return api.models.onSynced(() => {
      void loadModels();
    });
  }, [loadModels]);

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

  const addTrio = async () => {
    setTrioBusy(true);
    try {
      const result = await api.models.addTrio();
      await loadModels();
      const created = result.created.length;
      push(
        created > 0
          ? `Trio ${result.provider} : ${created} modèle(s) ajouté(s) pour la comparaison.`
          : `Trio ${result.provider} déjà configuré.`,
        created > 0 ? 'success' : 'info',
      );
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setTrioBusy(false);
    }
  };

  const addFree = async () => {
    setFreeBusy(true);
    try {
      const result = await api.models.addFree();
      await loadModels();
      const created = result.created.length;
      const parts = [];
      if (created > 0) parts.push(`${created} modèle(s) gratuit(s) ajouté(s)`);
      else parts.push('Modèles gratuits déjà configurés');
      if (result.filtered > 0) parts.push(`${result.filtered} modèle(s) payant(s) filtré(s)`);
      if (result.inactive > 0) parts.push(`${result.inactive} ajouté(s) inactif(s) hors pool permanent`);
      push(`${result.provider} : ${parts.join(' · ')}.`, created > 0 ? 'success' : 'info');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setFreeBusy(false);
    }
  };

  const openKeys = async (model: ModelRow) => {
    setKeyModel(model);
    setKeyPool(null);
    setKeyInput('');
    setKeyError(null);
    try {
      setKeyPool(await api.keyPools.get(model.api_model));
    } catch (err) {
      setKeyError(errorMessage(err));
    }
  };

  const refreshKeyPool = async (model: string, summary: ModelKeyPoolSummary) => {
    setKeyPool(summary);
    try {
      setPools(poolMap(await api.keyPools.list()));
    } catch {
      // Le résumé local reste affiché.
    }
    try {
      await loadModels();
    } catch {
      // Les modèles restent inchangés si le rechargement échoue.
    }
    void model;
  };

  const addPoolKeys = async () => {
    if (!keyModel || !keyInput.trim()) return;
    setKeyBusy(true);
    setKeyError(null);
    try {
      const result = await api.keyPools.add(keyModel.api_model, keyInput);
      setKeyInput('');
      await refreshKeyPool(keyModel.api_model, result);
      const extras = [];
      if (result.duplicates) extras.push(`${result.duplicates} doublon(s)`);
      if (result.rejected) extras.push(`${result.rejected} refusée(s)`);
      if (result.capped) extras.push(`${result.capped} au-delà de la limite`);
      push(
        `${result.added || 0} clé(s) ajoutée(s) pour ${keyModel.api_model}${extras.length ? ` (${extras.join(', ')})` : ''}.`,
        (result.added || 0) > 0 ? 'success' : 'info',
      );
    } catch (err) {
      setKeyError(errorMessage(err));
    } finally {
      setKeyBusy(false);
    }
  };

  const poolAction = async (action: (model: string) => Promise<ModelKeyPoolSummary>, message?: string) => {
    if (!keyModel) return;
    setKeyBusy(true);
    setKeyError(null);
    try {
      const result = await action(keyModel.api_model);
      await refreshKeyPool(keyModel.api_model, result);
      if (message) push(message, 'success');
    } catch (err) {
      setKeyError(errorMessage(err));
    } finally {
      setKeyBusy(false);
    }
  };

  const syncAll = async () => {
    setSyncBusy(true);
    try {
      const result = await api.models.syncAll();
      await loadModels();
      const created = result.created.length;
      if (created > 0) {
        push(`${created} nouveau(x) modèle(s) ajouté(s) depuis ${result.provider}.`, 'success');
      } else if (result.status === 'error') {
        push(`Le fournisseur n’a pas répondu : ${result.error || 'erreur inconnue'}.`, 'error');
      } else if (result.status === 'empty') {
        push(`Le fournisseur ${result.provider} a répondu sans lister de modèle.`, 'info');
      } else if (result.status === 'no_key') {
        push('Clé API absente : synchronisation impossible.', 'info');
      } else if (result.total > 0) {
        push(`Tous les modèles disponibles sont déjà configurés (${result.total}).`, 'info');
      } else {
        push('Aucun modèle disponible : vérifiez la clé API dans Paramètres.', 'info');
      }
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setSyncBusy(false);
    }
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

  const syncStatusText = (status: ModelSyncStatus): string => {
    const head = `Dernière synchronisation automatique : ${formatDate(status.at) || status.at}`;
    const provider = status.provider || 'principal';
    if (status.status === 'no_key') return `${head} · Clé API absente : synchronisation impossible.`;
    if (status.status === 'error') {
      return `${head} · Le fournisseur ${provider} n’a pas répondu${status.error ? ` : ${status.error}` : '.'}`;
    }
    if (status.status === 'empty') {
      return `${head} · Le fournisseur ${provider} a répondu sans lister de modèle.`;
    }
    if (status.added > 0) {
      const names = status.addedNames.length > 0 ? ` (${status.addedNames.join(', ')})` : '';
      return `${head} · ${status.added} nouveau(x) modèle(s) ajouté(s)${names} depuis ${provider} · ${status.total} modèle(s) disponible(s).`;
    }
    return `${head} · Aucun nouveau modèle chez ${provider} (${status.total} modèle(s) disponible(s), déjà configuré(s)).`;
  };

  const syncTone = !syncStatus
    ? 'border-line bg-panel-2 text-ink-dim'
    : syncStatus.status === 'error'
      ? 'border-rose-400/30 bg-rose-400/10 text-rose-200'
      : syncStatus.status === 'empty' || syncStatus.status === 'no_key'
        ? 'border-amber-400/30 bg-amber-400/10 text-amber-100'
        : syncStatus.added > 0
          ? 'border-neon-lime/30 bg-neon-lime/10 text-neon-lime'
          : 'border-line bg-panel-2 text-ink-dim';

  const activeCount = models.filter((m) => m.status === 'active').length;
  const ordered = [...models].sort((a, b) => Number(b.weight) - Number(a.weight));
  const topId = ordered.find((m) => m.status === 'active')?.id;
  const freeProvider = (() => {
    const url = String(settings?.baseUrl || '').trim();
    if (!url) return null;
    return (catalog?.providers || []).find((row) => url.startsWith(row.baseUrl.replace('{account_id}', ''))) || null;
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-dim">
          <span className="font-mono text-neon">{models.length}</span> modèle(s) enregistré(s) ·{' '}
          <span className="font-mono text-neon-lime">{activeCount}</span> actif(s)
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void addFree()}
            disabled={freeBusy}
            className="inline-flex items-center gap-2 rounded-xl border border-neon-lime/40 bg-neon-lime/10 px-4 py-2.5 text-sm font-semibold text-neon-lime transition hover:brightness-110 disabled:opacity-50"
          >
            {freeBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
            Modèles gratuits
          </button>
          <button
            type="button"
            onClick={() => void syncAll()}
            disabled={syncBusy}
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-neon/50 disabled:opacity-50"
          >
            {syncBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
            Ajouter tous les modèles disponibles
          </button>
          <button
            type="button"
            onClick={() => void addTrio()}
            disabled={trioBusy}
            className="inline-flex items-center gap-2 rounded-xl border border-neon/50 bg-neon/10 px-4 py-2.5 text-sm font-semibold text-neon transition hover:bg-neon/20 disabled:opacity-50"
          >
            {trioBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Boxes className="h-4 w-4" aria-hidden="true" />}
            Trio de comparaison
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter un modèle
          </button>
        </div>
      </div>

      {settings && !settings.hasKey && !settings.allowNoKey && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1">
            Sans clé API (ou allowNoKey), ces modèles ne peuvent pas répondre. Fournisseur actuel :{' '}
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

      <div
        role="status"
        data-sync-status={syncStatus?.status ?? 'never'}
        className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${syncTone}`}
      >
        <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1">
          {syncStatus
            ? syncStatusText(syncStatus)
            : 'Aucune synchronisation automatique pour le moment.'}
        </p>
      </div>

      {freeProvider && (
        <div className="space-y-1 rounded-xl border border-neon-lime/30 bg-neon-lime/5 px-4 py-3 text-xs text-ink-dim">
          <p className="font-semibold text-ink">
            Fournisseur gratuit : {freeProvider.label} · <span className="font-mono">{freeProvider.quota}</span>
          </p>
          <p>{freeProvider.notes}</p>
          {freeProvider.warning && <p className="text-amber-200">{freeProvider.warning}</p>}
          {!freeProvider.autoPool && (
            <p className="text-amber-200">
              Hors pool actif permanent : les modèles ajoutés restent inactifs. À utiliser en connexion nommée ou secours ponctuel.
            </p>
          )}
        </div>
      )}

      <p className="rounded-xl border border-line bg-panel-2 px-4 py-3 text-xs text-ink-dim">
        NEXUS-01 lit /models chez votre fournisseur et ajoute automatiquement les modèles disponibles. Pour les fournisseurs gratuits connus, une allowlist « gratuit seulement » filtre la liste avant tout ajout : les modèles payants ne sont jamais importés. La synchronisation tourne au démarrage, à chaque changement de fournisseur et toutes les 15 minutes. Un seul fournisseur alimente le pool actif : les autres passent par les secours (un modèle fixe) ou les connexions nommées.
      </p>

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
            Ajoutez tous les modèles disponibles depuis votre fournisseur, ou saisissez un identifiant à la main. Le trio de comparaison donne aussi trois candidats à l’évolution du noyau.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => void addFree()}
              disabled={freeBusy}
              className="inline-flex items-center gap-2 rounded-lg border border-neon-lime/40 bg-neon-lime/10 px-4 py-2 text-sm font-semibold text-neon-lime transition hover:brightness-110 disabled:opacity-50"
            >
              {freeBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
              Ajouter les modèles gratuits
            </button>
            <button
              type="button"
              onClick={() => void syncAll()}
              disabled={syncBusy}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-4 py-2 text-sm font-semibold text-ink transition hover:border-neon/50 disabled:opacity-50"
            >
              {syncBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
              Ajouter tous les modèles disponibles
            </button>
            <button
              type="button"
              onClick={() => void addTrio()}
              disabled={trioBusy}
              className="inline-flex items-center gap-2 rounded-lg border border-neon/50 bg-neon/10 px-4 py-2 text-sm font-semibold text-neon transition hover:bg-neon/20 disabled:opacity-50"
            >
              {trioBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Boxes className="h-4 w-4" aria-hidden="true" />}
              Ajouter le trio de comparaison
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter un modèle
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4"><ModelCapabilities models={models} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ordered.map((model) => {
            const rate =
              model.tasks_completed > 0
                ? Math.round((model.successes / model.tasks_completed) * 100)
                : 0;
            return (
              <article
                key={model.id}
                className={`min-w-0 rounded-2xl border p-5 ${
                  model.status === 'active' ? 'border-line bg-panel' : 'border-line/60 bg-panel/60'
                }`}
              >
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: model.color, boxShadow: `0 0 10px ${model.color}80` }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold leading-tight">{model.name}</p>
                      <p className="break-all font-mono text-[11px] text-ink-dim">
                        {model.provider} · {model.api_model}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 sm:shrink-0 sm:flex-col sm:items-end">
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

                <div className="my-4 grid grid-cols-3 gap-1.5 text-center">
                  <div className="min-w-0 rounded-lg bg-panel-2 px-1 py-1.5">
                    <p className="font-mono text-sm font-semibold">{model.tasks_completed}</p>
                    <p className="break-words text-[11px] text-ink-dim">tâches</p>
                  </div>
                  <div className="min-w-0 rounded-lg bg-panel-2 px-1 py-1.5">
                    <p className="font-mono text-sm font-semibold">{model.successes}</p>
                    <p className="break-words text-[11px] text-ink-dim">retenues</p>
                  </div>
                  <div className="min-w-0 rounded-lg bg-panel-2 px-1 py-1.5">
                    <p className="font-mono text-sm font-semibold" style={{ color: model.color }}>
                      {(model.avg_score * 100).toFixed(0)}
                    </p>
                    <p className="break-words text-[11px] text-ink-dim">score moy.</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void openKeys(model)}
                    aria-label={`Clés API de ${model.name}`}
                    className="inline-flex min-w-0 flex-1 basis-28 items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink-dim transition hover:border-neon/50 hover:text-ink"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    {pools[model.api_model.toLowerCase()]?.total
                      ? `${pools[model.api_model.toLowerCase()].available}/${pools[model.api_model.toLowerCase()].total} clés`
                      : 'Clés API'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleStatus(model)}
                    className={`inline-flex min-w-0 flex-1 basis-28 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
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
                    className="shrink-0 rounded-lg border border-line p-2 text-ink-dim transition hover:text-ink"
                    aria-label={`Modifier ${model.name}`}
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(model)}
                    className="shrink-0 rounded-lg border border-line p-2 text-ink-dim transition hover:border-rose-500/40 hover:text-rose-300"
                    aria-label={`Supprimer ${model.name}`}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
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
              className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60"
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
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60"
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
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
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
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60"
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

      <Modal
        open={keyModel !== null}
        title={`Rotation de clés API : ${keyModel?.name ?? 'modèle'}`}
        description={`Modèle API : ${keyModel?.api_model ?? ''}. Les clés sont chiffrées sur ce disque et ne sont jamais réaffichées en clair.`}
        onClose={() => setKeyModel(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setKeyModel(null)}
              className="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2"
            >
              Fermer
            </button>
            <button
              type="button"
              onClick={() => void poolAction((model) => api.keyPools.next(model), 'Clé suivante activée.')}
              disabled={keyBusy || !keyPool || keyPool.total < 2}
              className="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              Clé suivante
            </button>
            <button
              type="button"
              onClick={() => void poolAction((model) => api.keyPools.reset(model), 'États des clés réinitialisés.')}
              disabled={keyBusy || !keyPool || keyPool.total === 0}
              className="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              Réinitialiser
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {keyError && (
            <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {keyError}
            </p>
          )}
          <p className="text-xs text-ink-dim">
            Ajoutez jusqu’à 5 000 clés pour ce même modèle. La clé active reste utilisée jusqu’à épuisement ; en cas de 429 ou 402, NEXUS-01 passe automatiquement à la clé suivante. Un 401/403 marque la clé invalide. Si le pool est non vide, il remplace la clé principale pour ce modèle.
          </p>
          {keyPool && (
            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                ['Total', keyPool.total, 'text-ink'],
                ['Disponibles', keyPool.available, 'text-neon-lime'],
                ['Épuisées', keyPool.exhausted, 'text-amber-300'],
                ['Invalides', keyPool.invalid, 'text-rose-300'],
              ].map(([label, value, tone]) => (
                <div key={String(label)} className="rounded-lg border border-line bg-panel-2 px-2 py-2">
                  <p className={`font-mono text-sm font-semibold ${tone}`}>{String(value)}</p>
                  <p className="text-[11px] text-ink-dim">{String(label)}</p>
                </div>
              ))}
            </div>
          )}
          {keyPool?.activeHint && (
            <p className="font-mono text-[11px] text-ink-dim">Clé active : <span className="text-neon">{keyPool.activeHint}</span></p>
          )}
          <div>
            <label htmlFor="key-pool-input" className="mb-1.5 block text-xs font-semibold text-ink-dim">
              Ajouter des clés (une par ligne)
            </label>
            <textarea
              id="key-pool-input"
              value={keyInput}
              onChange={(event) => setKeyInput(event.target.value)}
              rows={4}
              spellCheck={false}
              placeholder="sk-…&#10;sk-…&#10;…"
              className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2 font-mono text-xs focus:border-neon/60"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void addPoolKeys()}
                disabled={keyBusy || !keyInput.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-neon px-3 py-2 text-xs font-semibold text-void transition hover:brightness-110 disabled:opacity-40"
              >
                {keyBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                Ajouter les clés
              </button>
              <button
                type="button"
                onClick={() => void poolAction((model) => api.keyPools.importCurrent(model), 'Clé principale importée dans le pool.')}
                disabled={keyBusy}
                className="rounded-lg border border-line px-3 py-2 text-xs text-ink transition hover:bg-panel-2 disabled:opacity-40"
              >
                Importer la clé principale
              </button>
              <button
                type="button"
                onClick={() => void poolAction((model) => api.keyPools.clear(model), 'Pool de clés vidé.')}
                disabled={keyBusy || !keyPool || keyPool.total === 0}
                className="rounded-lg border border-rose-500/30 px-3 py-2 text-xs text-rose-200 transition hover:bg-rose-500/10 disabled:opacity-40"
              >
                Vider le pool
              </button>
            </div>
          </div>
          {keyModel && (
            <InfisicalPoolSync
              model={keyModel.api_model}
              disabled={keyBusy}
              onSynced={(summary) => void refreshKeyPool(keyModel.api_model, summary)}
            />
          )}
          {keyPool && keyPool.keys.length > 0 ? (
            <ul className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-line bg-panel-2 p-2">
              {keyPool.keys.map((row, index) => (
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
                    onClick={() => void poolAction((model) => api.keyPools.removeKey(model, row.id), 'Clé retirée du pool.')}
                    disabled={keyBusy}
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
