import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CircleCheck,
  Download,
  FolderOpen,
  FolderPlus,
  Gauge,
  HardDrive,
  KeyRound,
  LoaderCircle,
  Network,
  Plug,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import AgentSettings from '../components/AgentSettings';
import MagnitudePanel from '../components/MagnitudePanel';
import ScultaPanel from '../components/ScultaPanel';
import McpPanel from '../components/McpPanel';
import FullBackups from '../components/FullBackups';
import LocalBackups from '../components/LocalBackups';
import { ConfirmDialog } from '../components/Modal';
import { useToast } from '../components/toast-context';
import {
  BRAIN_DEFAULT_MB,
  BRAIN_MAX_MB,
  BRAIN_MIN_MB,
  BRAIN_PRESETS,
  brainSizeParts,
  formatBrainSize,
  formatBytes,
  parseBrainSize,
  PROVIDERS,
} from '../lib/constants';
import type { BrainUnit } from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import type { AppInfo, MemoryStatus, ModelRow, SettingsView } from '../lib/types';

const TIMEOUTS = [
  { value: 15000, label: '15 s' },
  { value: 30000, label: '30 s' },
  { value: 45000, label: '45 s' },
  { value: 60000, label: '60 s' },
  { value: 120000, label: '120 s' },
];

export default function Settings() {
  const { push } = useToast();
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [models, setModels] = useState<ModelRow[]>([]);
  const [info, setInfo] = useState<AppInfo | null>(null);

  const [baseUrl, setBaseUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [judgeModel, setJudgeModel] = useState('');
  const [autoJudge, setAutoJudge] = useState(true);
  const [maxParallel, setMaxParallel] = useState(3);
  const [timeoutMs, setTimeoutMs] = useState(60000);
  const [dailyCallLimit, setDailyCallLimit] = useState(300);
  const [dailyTokenLimit, setDailyTokenLimit] = useState(2000000);
  const [expertMode, setExpertMode] = useState(true);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [clearingKey, setClearingKey] = useState(false);
  const [confirmClearKey, setConfirmClearKey] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipeBackups, setWipeBackups] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [memory, setMemory] = useState<MemoryStatus | null>(null);
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [brainSizeValue, setBrainSizeValue] = useState(String(BRAIN_DEFAULT_MB));
  const [brainSizeUnit, setBrainSizeUnit] = useState<BrainUnit>('Mo');
  const brainLimitMbInput = parseBrainSize(brainSizeValue, brainSizeUnit);

  const refreshMemory = async () => {
    try {
      const next = await api.memory.status();
      const parts = brainSizeParts(next.limitMb);
      setMemory(next);
      setBrainSizeValue(parts.value);
      setBrainSizeUnit(parts.unit);
    } catch {
      /* l'ancien état reste affiché */
    }
  };

  useEffect(() => {
    let alive = true;
    api.memory
      .status()
      .then((next) => {
        if (!alive) return;
        const parts = brainSizeParts(next.limitMb);
        setMemory(next);
        setBrainSizeValue(parts.value);
        setBrainSizeUnit(parts.unit);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    try {
      if (window.sessionStorage.getItem('nexus:focus-brain') === '1') {
        window.sessionStorage.removeItem('nexus:focus-brain');
        window.setTimeout(() => {
          document
            .getElementById('settings-cerveau')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
      }
    } catch {
      /* stockage de session indisponible */
    }
  }, [loading]);

  const installMemory = async () => {
    setMemoryBusy(true);
    try {
      const result = await api.memory.install();
      await refreshMemory();
      push(result.installed ? 'Obsidian est installé.' : result.error || 'Installation impossible.', result.installed ? 'success' : 'error');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setMemoryBusy(false);
    }
  };

  const createVault = async () => {
    setMemoryBusy(true);
    try {
      await api.memory.enable();
      await refreshMemory();
      push('Vault créé. La mémoire Obsidian est active.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setMemoryBusy(false);
    }
  };

  const chooseVault = async () => {
    setMemoryBusy(true);
    try {
      const result = await api.memory.choose();
      if (!result.canceled) {
        await refreshMemory();
        window.dispatchEvent(new Event('nexus:brain-updated'));
        push('Dossier du cerveau mis à jour.', 'success');
      }
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setMemoryBusy(false);
    }
  };

  const applyBrainPreset = (value: string, unit: BrainUnit) => {
    setBrainSizeValue(value);
    setBrainSizeUnit(unit);
  };

  const saveBrainSize = async () => {
    const limitMb = parseBrainSize(brainSizeValue, brainSizeUnit);
    if (limitMb === null) {
      push(
        `Choisissez une taille entre ${BRAIN_MIN_MB} Mo et ${formatBrainSize(BRAIN_MAX_MB)}.`,
        'error',
      );
      return;
    }
    setMemoryBusy(true);
    try {
      const next = await api.memory.setLimit(limitMb);
      const parts = brainSizeParts(next.limitMb);
      setMemory(next);
      setBrainSizeValue(parts.value);
      setBrainSizeUnit(parts.unit);
      setSettings((current) => (current ? { ...current, brainLimitMb: next.limitMb } : current));
      window.dispatchEvent(new Event('nexus:brain-updated'));
      push('Espace du cerveau enregistré.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setMemoryBusy(false);
    }
  };

  const disableMemory = async () => {
    setMemoryBusy(true);
    try {
      setMemory(await api.memory.disable());
      push('Mémoire Obsidian désactivée.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setMemoryBusy(false);
    }
  };

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [config, list, appInfo] = await Promise.all([
          api.settings.get(),
          api.models.list(),
          api.app.info(),
        ]);
        if (!alive) return;
        setSettings(config);
        setModels(list);
        setInfo(appInfo);
        setBaseUrl(config.baseUrl);
        setJudgeModel(config.judgeModel);
        setAutoJudge(config.autoJudge);
        setMaxParallel(config.maxParallel);
        setTimeoutMs(config.timeoutMs);
        setDailyCallLimit(config.dailyCallLimit);
        setExpertMode(config.expertMode !== false);
        setDailyTokenLimit(config.dailyTokenLimit);
      } catch (err) {
        if (alive) setError(errorMessage(err));
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, []);

  const test = async () => {
    setTesting(true);
    setTestError(null);
    setTestResult(null);
    try {
      const result = await api.settings.test({
        baseUrl: baseUrl.trim(),
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      });
      if (result.models.length === 0) {
        setTestError('Le service répond mais ne liste aucun modèle.');
      } else {
        setTestResult(`${result.models.length} modèle(s) disponible(s).`);
      }
    } catch (err) {
      setTestError(errorMessage(err));
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      const next = await api.settings.save({
        baseUrl: baseUrl.trim(),
        autoJudge,
        judgeModel,
        maxParallel,
        timeoutMs,
        dailyCallLimit,
        dailyTokenLimit,
        expertMode,
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      });
      setSettings(next);
      setApiKey('');
      setTestResult(null);
      push('Paramètres enregistrés.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const clearKey = async () => {
    setClearingKey(true);
    try {
      const next = await api.settings.clearKey();
      setSettings(next);
      setConfirmClearKey(false);
      push('Clé API supprimée de cet ordinateur.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setClearingKey(false);
    }
  };

  const wipeData = async () => {
    setWiping(true);
    try {
      await api.app.wipeData({ removeBackups: wipeBackups });
      push('Données supprimées. L’assistant va s’ouvrir.', 'success');
      window.location.hash = '#/console';
      window.location.reload();
    } catch (err) {
      setWiping(false);
      push(errorMessage(err), 'error');
    }
  };

  const restoreBackup = async () => {
    setRestoring(true);
    try {
      const result = await api.app.importData();
      if (result.canceled) {
        setRestoring(false);
        return;
      }
      const skipped = result.skipped ?? 0;
      push(
        skipped > 0
          ? `Sauvegarde restaurée. ${skipped} ligne(s) incomplète(s) ignorée(s).`
          : 'Sauvegarde restaurée.',
        'success',
      );
      window.location.hash = '#/console';
      window.location.reload();
    } catch (err) {
      setRestoring(false);
      push(errorMessage(err), 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <div key={index} className="h-36 animate-pulse rounded-2xl border border-line bg-panel" />
        ))}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Plug className="h-4 w-4 text-neon" aria-hidden="true" /> Fournisseur
        </h2>
        <p className="mb-4 text-sm text-ink-dim">
          Service compatible avec l'API OpenAI. Toutes les réponses viennent de là.
        </p>
        <div className="mb-3 flex flex-wrap gap-2">
          {PROVIDERS.filter((provider) => provider.baseUrl).map((provider) => (
            <button
              key={provider.label}
              type="button"
              onClick={() => {
                setBaseUrl(provider.baseUrl);
                if (provider.defaultKey) setApiKey(provider.defaultKey);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs transition ${
                baseUrl === provider.baseUrl
                  ? 'border-neon/60 bg-neon/10 text-neon'
                  : 'border-line bg-panel-2 text-ink-dim hover:text-ink'
              }`}
            >
              {provider.label}
            </button>
          ))}
        </div>
        <label htmlFor="settings-base" className="mb-1.5 block text-xs font-semibold text-ink-dim">
          Adresse de l'API
        </label>
        <input
          id="settings-base"
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          spellCheck={false}
          className="mb-4 w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm outline-none focus:border-neon/60"
        />

        <label htmlFor="settings-key" className="mb-1.5 block text-xs font-semibold text-ink-dim">
          Clé API {settings?.hasKey && <span className="font-mono text-neon">{settings.keyHint}</span>}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="settings-key"
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={settings?.hasKey ? 'Laisser vide pour garder la clé' : 'sk-…'}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm outline-none focus:border-neon/60"
          />
          <button
            type="button"
            onClick={() => void test()}
            disabled={testing || !baseUrl.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-neon/50 disabled:opacity-40"
          >
            {testing ? (
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plug className="h-4 w-4" aria-hidden="true" />
            )}
            Tester
          </button>
        </div>
        {settings?.hasKey && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {confirmClearKey ? (
              <>
                <span className="text-rose-200">Supprimer la clé enregistrée de ce disque ?</span>
                <button
                  type="button"
                  onClick={() => void clearKey()}
                  disabled={clearingKey}
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"
                >
                  {clearingKey ? 'Suppression…' : 'Oui, supprimer'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearKey(false)}
                  className="rounded-lg border border-line px-3 py-1.5 text-ink-dim transition hover:text-ink"
                >
                  Annuler
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearKey(true)}
                className="text-rose-300 underline decoration-rose-500/40 underline-offset-2 transition hover:text-rose-200"
              >
                Supprimer la clé enregistrée
              </button>
            )}
          </div>
        )}
        {testResult && (
          <p role="status" className="mt-2 flex items-center gap-2 text-sm text-neon-lime">
            <CircleCheck className="h-4 w-4" aria-hidden="true" /> {testResult}
          </p>
        )}
        {testError && (
          <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-rose-300">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {testError}
          </p>
        )}
        <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-dim">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neon-lime" aria-hidden="true" />
          La clé est chiffrée par Windows (DPAPI) dans le dossier de l'application.
        </p>
      </section>

      <MagnitudePanel
        onSettingsUpdated={(next) => {
          setSettings(next);
          setBaseUrl(next.baseUrl);
          setMaxParallel(next.maxParallel);
        }}
        onParallelUpdated={(value) => setMaxParallel(value)}
      />

      <ScultaPanel onSettingsUpdated={(next) => setSettings(next)} />

      <McpPanel onSettingsUpdated={(next) => setSettings(next)} />

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Scale className="h-4 w-4 text-neon" aria-hidden="true" /> Classement des réponses
        </h2>
        <p className="mb-4 text-sm text-ink-dim">
          Un modèle juge note les réponses. Sans juge, l'agent estime avec la latence et la longueur
          et l'indique clairement. L'appel au juge est facturé par votre fournisseur, comme un
          message normal.
        </p>

        <label className="mb-3 flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={autoJudge}
            onChange={(event) => setAutoJudge(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-cyan-400"
          />
          <span>
            Utiliser un modèle juge
            <span className="block text-xs text-ink-dim">
              Un modèle absent du lot noté est choisi. Un modèle ne se note jamais lui-même.
            </span>
          </span>
        </label>

        <label htmlFor="settings-judge" className="mb-1.5 block text-xs font-semibold text-ink-dim">
          Modèle juge
        </label>
        <select
          id="settings-judge"
          value={judgeModel}
          onChange={(event) => setJudgeModel(event.target.value)}
          disabled={!autoJudge}
          className="mb-4 w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60 disabled:opacity-50"
        >
          <option value="">Automatique</option>
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name}
            </option>
          ))}
        </select>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-parallel"
              className="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink-dim"
            >
              <span>Modèles par tâche</span>
              <span className="font-mono text-neon">{maxParallel}</span>
            </label>
            <input
              id="settings-parallel"
              type="range"
              min={1}
              max={6}
              step={1}
              value={maxParallel}
              onChange={(event) => setMaxParallel(Number.parseInt(event.target.value, 10))}
              className="w-full"
            />
          </div>
          <div>
            <label
              htmlFor="settings-timeout"
              className="mb-1.5 block text-xs font-semibold text-ink-dim"
            >
              Délai par appel
            </label>
            <select
              id="settings-timeout"
              value={timeoutMs}
              onChange={(event) => setTimeoutMs(Number.parseInt(event.target.value, 10))}
              className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60"
            >
              {TIMEOUTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <SlidersHorizontal className="h-4 w-4 text-neon" aria-hidden="true" /> Comportement de l'agent
        </h2>
        <label className="mt-3 flex items-start gap-3">
          <input
            type="checkbox"
            checked={expertMode}
            onChange={(event) => setExpertMode(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#22d3ee]"
          />
          <span>
            <span className="block text-sm font-semibold">Mode expert (zéro remplissage)</span>
            <span className="mt-1 block text-sm text-ink-dim">
              Réponses directes, code complet, analyse structurée. Chaque modèle garde sa température,
              y compris après une mutation d'Évolution ; top_p 0,9 et pénalités 0 s'ajoutent.
              La sortie monte à 4096 jetons en mode expert, 1400 hors mode expert ; le juge garde
              500. Désactivez pour revenir au prompt simple.
            </span>
          </span>
        </label>
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Gauge className="h-4 w-4 text-neon" aria-hidden="true" /> Budget quotidien
        </h2>
        <p className="mb-4 text-sm text-ink-dim">
          Un appel est une requête envoyée à un modèle, juge compris. 0 = pas de plafond. Votre
          fournisseur fixe ses prix ; l'application plafonne les appels et les jetons qu'elle
          contrôle.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-calls"
              className="mb-1.5 block text-xs font-semibold text-ink-dim"
            >
              Appels par jour
            </label>
            <input
              id="settings-calls"
              type="number"
              min={0}
              max={10000}
              step={10}
              value={dailyCallLimit}
              onChange={(event) =>
                setDailyCallLimit(Math.max(0, Number.parseInt(event.target.value, 10) || 0))
              }
              className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm outline-none focus:border-neon/60"
            />
          </div>
          <div>
            <label
              htmlFor="settings-tokens"
              className="mb-1.5 block text-xs font-semibold text-ink-dim"
            >
              Jetons par jour
            </label>
            <input
              id="settings-tokens"
              type="number"
              min={0}
              max={50000000}
              step={100000}
              value={dailyTokenLimit}
              onChange={(event) =>
                setDailyTokenLimit(Math.max(0, Number.parseInt(event.target.value, 10) || 0))
              }
              className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm outline-none focus:border-neon/60"
            />
          </div>
        </div>
        {settings && (
          <p role="status" className="mt-3 font-mono text-xs text-ink-dim">
            Aujourd'hui : {settings.usage.calls} appel(s) ·{' '}
            {settings.usage.tokens.toLocaleString('fr-FR')} jeton(s)
          </p>
        )}
      </section>

      <AgentSettings />

      <section id="settings-cerveau" className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Network className="h-4 w-4 text-neon" aria-hidden="true" /> Cerveau et mémoire Obsidian
        </h2>
        <p className="mb-4 text-sm text-ink-dim">
          L'agent écrit seul chaque tâche et chaque échange dans son cerveau, puis relit ses notes
          avant de répondre. Vous choisissez le dossier et l'espace alloué. Les notes sont en clair
          dans ce dossier.
        </p>
        {memory?.enabled ? (
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-ink-dim">Dossier du cerveau</p>
              <p className="break-all rounded-lg border border-line bg-panel-2 px-3 py-2 font-mono text-xs text-ink">
                {memory.vault}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-panel-2 px-3 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Espace utilisé</span>
                <span className="font-mono text-xs text-ink-dim">
                  {formatBytes(memory.usedBytes)} sur {formatBrainSize(memory.limitMb)}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-void" aria-hidden="true">
                <div
                  className={`h-full rounded-full ${memory.full ? 'bg-rose-400' : 'bg-neon'}`}
                  style={{
                    width: `${Math.min(100, Math.round((memory.usedBytes / Math.max(1, memory.limitBytes)) * 100))}%`,
                  }}
                />
              </div>
              <p className={`mt-2 text-xs ${memory.full ? 'text-rose-200' : 'text-ink-dim'}`}>
                {memory.full
                  ? 'Le cerveau est plein. Agrandissez l’espace pour enregistrer de nouvelles notes.'
                  : `${memory.notes} note(s). Tout compte qui ouvre ce dossier peut les lire. « Effacer toutes mes données » ne supprime pas le cerveau.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  api.memory.open().catch((err: unknown) => push(errorMessage(err), 'error'));
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2"
              >
                <FolderOpen className="h-4 w-4" aria-hidden="true" /> Ouvrir le dossier
              </button>
              <button
                type="button"
                onClick={() => void chooseVault()}
                disabled={memoryBusy}
                className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-50"
              >
                <FolderOpen className="h-4 w-4" aria-hidden="true" /> Changer de dossier
              </button>
              <button
                type="button"
                onClick={() => void disableMemory()}
                disabled={memoryBusy}
                className="rounded-lg border border-line px-3 py-2 text-sm text-ink-dim transition hover:text-ink disabled:opacity-50"
              >
                Désactiver
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">
              {memory?.installed
                ? 'Obsidian est installé.'
                : 'Obsidian n’est pas installé sur ce Windows.'}
            </p>
            <div className="flex flex-wrap gap-2">
              {!memory?.installed && (
                <button
                  type="button"
                  onClick={() => void installMemory()}
                  disabled={memoryBusy}
                  className="inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
                >
                  {memoryBusy ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  Installer Obsidian
                </button>
              )}
              <button
                type="button"
                onClick={() => void createVault()}
                disabled={memoryBusy}
                className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-50"
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" /> Créer le vault
              </button>
              <button
                type="button"
                onClick={() => void chooseVault()}
                disabled={memoryBusy}
                className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink-dim transition hover:text-ink disabled:opacity-50"
              >
                Choisir un dossier
              </button>
            </div>
            <p className="break-all text-xs text-ink-dim">
              Vault par défaut : {memory?.defaultVault ?? '…'}
            </p>
          </div>
        )}

        <div className="mt-4 border-t border-line pt-4">
          <p className="mb-1.5 text-xs font-semibold text-ink-dim">Taille allouée au cerveau</p>
          <div className="mb-3 flex flex-wrap gap-2">
            {BRAIN_PRESETS.map((preset) => {
              const active = brainLimitMbInput === preset.mb;
              return (
                <button
                  key={preset.mb}
                  type="button"
                  onClick={() => applyBrainPreset(preset.value, preset.unit)}
                  className={`rounded-lg border px-3 py-1.5 text-xs transition ${
                    active
                      ? 'border-neon/60 bg-neon/10 text-neon'
                      : 'border-line bg-panel-2 text-ink-dim hover:text-ink'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="settings-brain-size"
                className="mb-1.5 block text-xs font-semibold text-ink-dim"
              >
                Valeur libre
              </label>
              <input
                id="settings-brain-size"
                type="number"
                min="0"
                step="any"
                value={brainSizeValue}
                onChange={(event) => setBrainSizeValue(event.target.value)}
                className="w-32 rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm outline-none focus:border-neon/60"
              />
            </div>
            <select
              aria-label="Unité de taille du cerveau"
              value={brainSizeUnit}
              onChange={(event) => setBrainSizeUnit(event.target.value as BrainUnit)}
              className="rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60"
            >
              <option value="Mo">Mo</option>
              <option value="Go">Go</option>
            </select>
            <button
              type="button"
              onClick={() => void saveBrainSize()}
              disabled={memoryBusy || brainLimitMbInput === null}
              className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-sm font-semibold text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              {memoryBusy ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              Enregistrer la taille
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-dim">
            {brainLimitMbInput === null
              ? `Entre ${BRAIN_MIN_MB} Mo et ${formatBrainSize(BRAIN_MAX_MB)}.`
              : `Soit ${formatBrainSize(brainLimitMbInput)}. Si la limite est atteinte, les nouvelles notes ne sont pas écrites et une alerte s’affiche.`}
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <HardDrive className="h-4 w-4 text-neon" aria-hidden="true" /> Données locales
        </h2>
        <dl className="space-y-2 font-mono text-xs text-ink-dim">
          <div>
            <dt className="text-[11px] uppercase tracking-wider">Fichier de données</dt>
            <dd className="break-all text-ink">{info?.dataFile ?? '-'}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wider">Journal</dt>
            <dd className="break-all text-ink">{info?.logFile ?? '-'}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              api.app.openLog().catch((err: unknown) => push(errorMessage(err), 'error'));
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2"
          >
            <FolderOpen className="h-4 w-4" aria-hidden="true" /> Ouvrir le journal
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                const result = await api.app.exportData();
                if (result.file) push(`Export enregistré : ${result.file}`, 'success');
              } catch (err) {
                push(errorMessage(err), 'error');
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2"
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Exporter les données
          </button>
          <button
            type="button"
            onClick={() => {
              setWipeBackups(false);
              setConfirmWipe(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-500/30 px-3 py-2 text-sm text-rose-200 transition hover:bg-rose-500/10"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Effacer toutes mes données
          </button>
          <button
            type="button"
            onClick={() => setConfirmRestore(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2"
          >
            <Upload className="h-4 w-4" aria-hidden="true" /> Restaurer une sauvegarde
          </button>
        </div>
        <p className="mt-3 text-xs text-ink-dim">
          L’export est chiffré par Windows et ne contient pas la clé API. Seul NEXUS-01 sur ce
          compte Windows peut le relire. Une sauvegarde complète, elle, contient les clés API et la
          clé réseau Magnitude chiffrées.
        </p>
        <p className="mt-1 text-xs text-ink-dim">
          Aucun serveur NEXUS-01 : les tâches, scores et messages restent sur ce disque.
        </p>
      </section>

      <LocalBackups />

      <FullBackups />

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Scale className="h-4 w-4 text-neon" aria-hidden="true" /> Informations légales
        </h2>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/confidentialite"
            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2"
          >
            <ShieldCheck className="h-4 w-4 text-neon-lime" aria-hidden="true" /> Confidentialité
            (RGPD)
          </Link>
          <Link
            to="/conditions"
            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2"
          >
            <Scale className="h-4 w-4 text-neon" aria-hidden="true" /> CGU
          </Link>
        </div>
        <p className="mt-3 text-xs text-ink-dim">
          Aucun serveur, aucun traceur, aucun cookie. Les licences des bibliothèques sont listées
          dans les conditions.
        </p>
      </section>

      <ConfirmDialog
        open={confirmRestore}
        title="Restaurer une sauvegarde ?"
        message="Les données actuelles seront remplacées par le fichier choisi. Un export ne contient pas la clé API : vous devrez la saisir à nouveau."
        confirmLabel="Restaurer"
        busy={restoring}
        onConfirm={() => void restoreBackup()}
        onCancel={() => setConfirmRestore(false)}
      />

      <ConfirmDialog
        open={confirmWipe}
        title="Effacer toutes mes données ?"
        message={`Les données de l'application, la clé API, le coffre, les journaux, les sauvegardes complètes${
          wipeBackups ? ', les copies de secours locales' : ''
        } et les fichiers de travail sont effacés ; ${
          wipeBackups
            ? memory?.enabled
              ? 'restent le dossier Obsidian et le cache du navigateur.'
              : 'reste le cache du navigateur.'
            : memory?.enabled
              ? 'restent les copies de secours locales, le dossier Obsidian et le cache du navigateur.'
              : 'restent les copies de secours locales et le cache du navigateur.'
        }`}
        checkbox={{
          label: 'Supprimer aussi les copies de secours locales',
          checked: wipeBackups,
          onChange: setWipeBackups,
        }}
        confirmLabel="Tout effacer"
        busy={wiping}
        onConfirm={() => void wipeData()}
        onCancel={() => setConfirmWipe(false)}
      />

      {info && (
        <p className="font-mono text-[11px] text-ink-dim">
          NEXUS-01 {info.version} · Electron {info.electron} · Chromium {info.chrome} · Node{' '}
          {info.node}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}

      <div className="flex justify-end border-t border-line pt-4">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-neon px-5 py-3 text-sm font-semibold text-void shadow-lg shadow-black/40 transition hover:brightness-110 disabled:opacity-50"
        >
          {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {saving ? 'Enregistrement…' : 'Enregistrer les paramètres'}
        </button>
      </div>
    </div>
  );
}
