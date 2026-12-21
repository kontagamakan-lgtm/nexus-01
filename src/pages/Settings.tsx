import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CircleCheck,
  Download,
  FolderOpen,
  Gauge,
  HardDrive,
  KeyRound,
  LoaderCircle,
  Plug,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  Upload,
  Wrench,
} from 'lucide-react';
import AgentSettings from '../components/AgentSettings';
import BrainSettings from '../components/BrainSettings';
import ExternalToolsSetup from '../components/ExternalToolsSetup';
import MagnitudePanel from '../components/MagnitudePanel';
import ScultaPanel from '../components/ScultaPanel';
import McpPanel from '../components/McpPanel';
import InfisicalPanel from '../components/InfisicalPanel';
import FullBackups from '../components/FullBackups';
import LocalBackups from '../components/LocalBackups';
import { ConfirmDialog } from '../components/Modal';
import { useToast } from '../components/toast-context';
import { mergeProviderPresets } from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import type { AppInfo, ModelRow, ProviderCatalog, SettingsView } from '../lib/types';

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
  const [allowNoKey, setAllowNoKey] = useState(false);
  const [catalog, setCatalog] = useState<ProviderCatalog | null>(null);
  const [judgeModel, setJudgeModel] = useState('');
  const [judgePassThreshold, setJudgePassThreshold] = useState('50');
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
  const [memoryEnabled, setMemoryEnabled] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const providerOptions = useMemo(() => mergeProviderPresets(catalog), [catalog]);
  const matchedProvider = useMemo(
    () => providerOptions.find((p) => p.baseUrl && baseUrl.trim().startsWith(p.baseUrl.replace('{account_id}', ''))) || null,
    [baseUrl, providerOptions],
  );
  const parallelLimit = matchedProvider?.maxParallelHint || 6;
  const effectiveParallel = Math.max(1, Math.min(maxParallel, parallelLimit));

  useEffect(() => {
    let alive = true;
    api.providers
      .catalog()
      .then((result) => {
        if (alive) setCatalog(result);
      })
      .catch(() => {
        /* catalogue facultatif : les presets locaux restent disponibles */
      });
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
        setAllowNoKey(config.allowNoKey === true);
        setJudgeModel(config.judgeModel);
        setJudgePassThreshold(String(config.judgePassThreshold ?? 50));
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
        allowNoKey,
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
        allowNoKey,
        autoJudge,
        judgeModel,
        judgePassThreshold: judgePassThreshold.trim() === '' ? 50 : Math.round(Number(judgePassThreshold)),
        maxParallel: effectiveParallel,
        timeoutMs,
        dailyCallLimit,
        dailyTokenLimit,
        expertMode,
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      });
      setSettings(next);
      setMaxParallel(next.maxParallel);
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
          {providerOptions.filter((provider) => provider.baseUrl).map((provider) => (
            <button
              key={provider.label}
              type="button"
              onClick={() => {
                setBaseUrl(provider.baseUrl);
                setAllowNoKey(provider.keyless === true);
                if (provider.maxParallelHint) {
                  setMaxParallel((current) => Math.max(1, Math.min(current, provider.maxParallelHint || 1)));
                }
                if (provider.defaultKey) setApiKey(provider.defaultKey);
                else if (provider.keyless || apiKey === 'magnitude-local') setApiKey('');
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
        {(matchedProvider?.warning || matchedProvider?.notes || matchedProvider?.quota) && (
          <div className="mb-3 space-y-1 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
            {matchedProvider.warning && <p>{matchedProvider.warning}</p>}
            {matchedProvider.notes && <p className="text-amber-100/80">{matchedProvider.notes}</p>}
            {matchedProvider.quota && <p className="font-mono text-[11px] text-amber-100/80">Quota : {matchedProvider.quota}</p>}
          </div>
        )}
        <label htmlFor="settings-base" className="mb-1.5 block text-xs font-semibold text-ink-dim">
          Adresse de l'API
        </label>
        <input
          id="settings-base"
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          spellCheck={false}
          className="mb-4 w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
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
              placeholder={allowNoKey ? 'Aucune clé (allowNoKey activé)' : settings?.hasKey ? 'Laisser vide pour garder la clé' : 'sk-…'}
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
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
        <button
          type="button"
          role="switch"
          aria-checked={allowNoKey}
          onClick={() => setAllowNoKey((value) => !value)}
          className={`mt-3 flex w-full items-start gap-2.5 rounded-xl border p-3 text-left text-sm transition ${
            allowNoKey ? 'border-neon/50 bg-neon/5' : 'border-line bg-panel-2'
          }`}
        >
          <span
            aria-hidden="true"
            className={`mt-0.5 flex h-4 w-8 shrink-0 items-center rounded-full p-0.5 transition ${
              allowNoKey ? 'justify-end bg-neon' : 'justify-start bg-line'
            }`}
          >
            <span className="h-3 w-3 rounded-full bg-void" />
          </span>
          <span>
            Autoriser sans clé (allowNoKey)
            <span className="mt-0.5 block text-xs text-ink-dim">
              Requis pour OVHcloud, Kilo et LLM7 en accès anonyme. Aucune fausse clé n’est envoyée.
            </span>
          </span>
        </button>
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

      <InfisicalPanel />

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
          className="mb-4 w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60 disabled:opacity-50"
        >
          <option value="">Automatique</option>
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name}
            </option>
          ))}
        </select>

        <div className="mb-4 max-w-xs">
          <label htmlFor="settings-judge-threshold" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Seuil de réussite du juge
          </label>
          <input
            id="settings-judge-threshold"
            type="number"
            min={0}
            max={100}
            step={1}
            value={judgePassThreshold}
            onChange={(event) => setJudgePassThreshold(event.target.value)}
            className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
          />
          <p className="mt-1.5 text-xs text-ink-dim">
            Score minimal sur 100 pour qu’une réponse du juge compte comme réussie. 50 par défaut.
            Les rapports existants sont recalculés sans relancer les scénarios.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-parallel"
              className="mb-1.5 flex items-center justify-between text-xs font-semibold text-ink-dim"
            >
              <span>Modèles par tâche</span>
              <span className="font-mono text-neon">{effectiveParallel}</span>
            </label>
            <input
              id="settings-parallel"
              type="range"
              min={1}
              max={parallelLimit}
              step={1}
              value={effectiveParallel}
              onChange={(event) =>
                setMaxParallel(Math.min(parallelLimit, Number.parseInt(event.target.value, 10)))
              }
              aria-describedby={matchedProvider?.maxParallelHint ? 'settings-parallel-hint' : undefined}
              className="w-full"
            />
            {matchedProvider?.maxParallelHint && (
              <p id="settings-parallel-hint" className="mt-1.5 text-xs text-ink-dim">
                {matchedProvider.label} : {matchedProvider.maxParallelHint} modèle(s) par tâche au maximum.
                {matchedProvider.label === 'Groq' ? ' Le 3e modèle sert de juge.' : ''}
              </p>
            )}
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
              className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60"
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
              className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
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
              className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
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

      <BrainSettings
        onEnabledChange={setMemoryEnabled}
        onLimitSaved={(limitMb) =>
          setSettings((current) => (current ? { ...current, brainLimitMb: limitMb } : current))
        }
      />

      <section className="rounded-2xl border border-line bg-panel p-5">
        <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Wrench className="h-4 w-4 text-neon" aria-hidden="true" /> Assistant d’installation
        </h2>
        <p className="mb-3 text-sm text-ink-dim">
          L’assistant détecte les outils externes et installe tous les outils manquants en un
          clic. Vous pouvez le relancer même si le premier démarrage est terminé.
        </p>
        <button
          type="button"
          aria-expanded={toolsOpen}
          aria-controls="settings-tools-assistant"
          onClick={() => setToolsOpen((value) => !value)}
          className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2"
        >
          <Wrench className="h-4 w-4" aria-hidden="true" />
          {toolsOpen
            ? 'Fermer l’assistant d’installation des outils externes'
            : 'Relancer l’assistant d’installation des outils externes'}
        </button>
        <div id="settings-tools-assistant" hidden={!toolsOpen} className="mt-4">
          {toolsOpen && <ExternalToolsSetup />}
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
            ? memoryEnabled
              ? 'restent le dossier Obsidian et le cache du navigateur.'
              : 'reste le cache du navigateur.'
            : memoryEnabled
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
