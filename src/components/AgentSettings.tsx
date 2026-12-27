import { useEffect, useState } from 'react';
import { Bot, FolderOpen, KeyRound, LoaderCircle, Plus, Route, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import type { BudgetSummary, ProviderCatalog, ProviderInput, RouteStatus, SettingsView } from '../lib/types';

interface ProviderRow {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  enabled: boolean;
  allowNoKey: boolean;
  apiKey: string;
  hasKey: boolean;
  keyHint: string;
  clearKey: boolean;
  priceInputPerM: string;
  priceOutputPerM: string;
}

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60';
}

function numberValue(value: string): number {
  const parsed = Number(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function numberValueOr(value: string, fallback: number): number {
  if (!String(value).trim()) return fallback;
  return numberValue(value);
}

const CHATTERBOX_LANGUAGES: { code: string; label: string }[] = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'Anglais' },
  { code: 'ar', label: 'Arabe' },
  { code: 'zh', label: 'Chinois' },
  { code: 'da', label: 'Danois' },
  { code: 'nl', label: 'Néerlandais' },
  { code: 'fi', label: 'Finnois' },
  { code: 'de', label: 'Allemand' },
  { code: 'el', label: 'Grec' },
  { code: 'he', label: 'Hébreu' },
  { code: 'hi', label: 'Hindi' },
  { code: 'it', label: 'Italien' },
  { code: 'ja', label: 'Japonais' },
  { code: 'ko', label: 'Coréen' },
  { code: 'ms', label: 'Malais' },
  { code: 'no', label: 'Norvégien' },
  { code: 'pl', label: 'Polonais' },
  { code: 'pt', label: 'Portugais' },
  { code: 'ru', label: 'Russe' },
  { code: 'es', label: 'Espagnol' },
  { code: 'sw', label: 'Swahili' },
  { code: 'sv', label: 'Suédois' },
  { code: 'tr', label: 'Turc' },
];

export default function AgentSettings() {
  const { push } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [budget, setBudget] = useState<BudgetSummary | null>(null);
  const [routes, setRoutes] = useState<RouteStatus | null>(null);

  const [allowedRoot, setAllowedRoot] = useState('');
  const [webEnabled, setWebEnabled] = useState(false);
  const [browserEnabled, setBrowserEnabled] = useState(false);
  const [browserAllowedDomains, setBrowserAllowedDomains] = useState('');
  const [shellEnabled, setShellEnabled] = useState(false);
  const [agentModel, setAgentModel] = useState('');
  const [agentMaxSteps, setAgentMaxSteps] = useState('8');
  const [contextBudgetTokens, setContextBudgetTokens] = useState('6000');
  const [weeklyBudgetUsd, setWeeklyBudgetUsd] = useState('0');
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState('0');
  const [priceInputPerM, setPriceInputPerM] = useState('0');
  const [priceOutputPerM, setPriceOutputPerM] = useState('0');
  const [evolutionEnabled, setEvolutionEnabled] = useState(false);
  const [evolutionMaxCyclesPerDay, setEvolutionMaxCyclesPerDay] = useState('1000');
  const [notifyDesktop, setNotifyDesktop] = useState(true);
  const [autonomyMode, setAutonomyMode] = useState(false);
  const [autonomyAllowDangerous, setAutonomyAllowDangerous] = useState(false);
  const [autonomyMaxCyclesPerDay, setAutonomyMaxCyclesPerDay] = useState('5');
  const [contextControlEnabled, setContextControlEnabled] = useState(false);
  const [suggestionsEnabled, setSuggestionsEnabled] = useState(false);
  const [instinctObserverEnabled, setInstinctObserverEnabled] = useState(false);
  const [riskGateMode, setRiskGateMode] = useState<'off' | 'advise' | 'block'>('advise');
  const [voiceSttUrl, setVoiceSttUrl] = useState('http://127.0.0.1:8178/inference');
  const [voiceSttEnabled, setVoiceSttEnabled] = useState(false);
  const [voiceTtsEnabled, setVoiceTtsEnabled] = useState(true);
  const [voiceTtsEngine, setVoiceTtsEngine] = useState<'system' | 'chatterbox'>('system');
  const [voiceChatterboxUrl, setVoiceChatterboxUrl] = useState('http://127.0.0.1:8180');
  const [voiceChatterboxModel, setVoiceChatterboxModel] = useState<'multilingual' | 'turbo' | 'nano' | 'original'>('multilingual');
  const [voiceChatterboxLanguage, setVoiceChatterboxLanguage] = useState('fr');
  const [voiceChatterboxExaggeration, setVoiceChatterboxExaggeration] = useState('0.5');
  const [voiceChatterboxCfgWeight, setVoiceChatterboxCfgWeight] = useState('0.5');
  const [voiceChatterboxTemperature, setVoiceChatterboxTemperature] = useState('0.8');
  const [voiceChatterboxReferencePath, setVoiceChatterboxReferencePath] = useState('');
  const [voiceChatterboxCloningConsent, setVoiceChatterboxCloningConsent] = useState(false);
  const [voiceChatterboxAutoFallback, setVoiceChatterboxAutoFallback] = useState(true);
  const [chatterboxHealth, setChatterboxHealth] = useState('');
  const [checkingChatterbox, setCheckingChatterbox] = useState(false);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [catalog, setCatalog] = useState<ProviderCatalog | null>(null);

  const applySettings = (config: SettingsView) => {
    setSettings(config);
    setAllowedRoot(config.allowedRoot);
    setWebEnabled(config.webEnabled);
    setBrowserEnabled(config.browserEnabled);
    setBrowserAllowedDomains(config.browserAllowedDomains);
    setShellEnabled(config.shellEnabled);
    setAgentModel(config.agentModel);
    setAgentMaxSteps(String(config.agentMaxSteps));
    setContextBudgetTokens(String(config.contextBudgetTokens));
    setWeeklyBudgetUsd(String(config.weeklyBudgetUsd));
    setMonthlyBudgetUsd(String(config.monthlyBudgetUsd));
    setPriceInputPerM(String(config.priceInputPerM));
    setPriceOutputPerM(String(config.priceOutputPerM));
    setEvolutionEnabled(config.evolutionEnabled);
    setEvolutionMaxCyclesPerDay(String(config.evolutionMaxCyclesPerDay));
    setNotifyDesktop(config.notifyDesktop);
    setAutonomyMode(config.autonomyMode);
    setAutonomyAllowDangerous(config.autonomyAllowDangerous);
    setAutonomyMaxCyclesPerDay(String(config.autonomyMaxCyclesPerDay));
    setContextControlEnabled(Boolean(config.contextControlEnabled));
    setSuggestionsEnabled(Boolean(config.suggestionsEnabled));
    setInstinctObserverEnabled(Boolean(config.instinctObserverEnabled));
    setRiskGateMode(config.riskGateMode === 'off' || config.riskGateMode === 'block' ? config.riskGateMode : 'advise');
    setVoiceSttUrl(config.voiceSttUrl || 'http://127.0.0.1:8178/inference');
    setVoiceSttEnabled(Boolean(config.voiceSttEnabled));
    setVoiceTtsEnabled(config.voiceTtsEnabled !== false);
    setVoiceTtsEngine(config.voiceTtsEngine === 'chatterbox' ? 'chatterbox' : 'system');
    setVoiceChatterboxUrl(config.voiceChatterboxUrl || 'http://127.0.0.1:8180');
    setVoiceChatterboxModel(config.voiceChatterboxModel || 'multilingual');
    setVoiceChatterboxLanguage(config.voiceChatterboxLanguage || 'fr');
    setVoiceChatterboxExaggeration(String(config.voiceChatterboxExaggeration ?? 0.5));
    setVoiceChatterboxCfgWeight(String(config.voiceChatterboxCfgWeight ?? 0.5));
    setVoiceChatterboxTemperature(String(config.voiceChatterboxTemperature ?? 0.8));
    setVoiceChatterboxReferencePath(config.voiceChatterboxReferencePath || '');
    setVoiceChatterboxCloningConsent(config.voiceChatterboxCloningConsent === true);
    setVoiceChatterboxAutoFallback(config.voiceChatterboxAutoFallback !== false);
    setProviders(
      (config.providers || []).map((row) => ({
        id: row.id,
        name: row.name,
        baseUrl: row.baseUrl,
        model: row.model,
        enabled: row.enabled,
        allowNoKey: row.allowNoKey === true,
        apiKey: '',
        hasKey: row.hasKey,
        keyHint: row.keyHint,
        clearKey: false,
        priceInputPerM: row.priceInputPerM === undefined ? '0' : String(row.priceInputPerM),
        priceOutputPerM: row.priceOutputPerM === undefined ? '0' : String(row.priceOutputPerM),
      })),
    );
  };

  const refreshAux = async () => {
    try {
      const [budgetState, routeState] = await Promise.all([api.budget.summary(), api.routes.status()]);
      setBudget(budgetState);
      setRoutes(routeState);
    } catch {
      /* indicateurs facultatifs */
    }
  };

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.settings.get(),
      api.budget.summary().catch(() => null),
      api.routes.status().catch(() => null),
      api.providers.catalog().catch(() => null),
    ])
      .then(([config, budgetState, routeState, catalogState]) => {
        if (!alive) return;
        applySettings(config);
        if (budgetState) setBudget(budgetState);
        if (routeState) setRoutes(routeState);
        if (catalogState) setCatalog(catalogState);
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
  }, [push]);

  const pickFolder = async () => {
    try {
      const picked = await api.agent.pickFolder();
      if (!picked.canceled && picked.path) setAllowedRoot(picked.path);
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const updateProvider = (index: number, patch: Partial<ProviderRow>) => {
    setProviders((rows) => rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  };

  const addProvider = () => {
    setProviders((rows) => [
      ...rows,
      {
        id: '',
        name: `Secours ${rows.length + 1}`,
        baseUrl: '',
        model: '',
        enabled: true,
        allowNoKey: false,
        apiKey: '',
        hasKey: false,
        keyHint: '',
        clearKey: false,
        priceInputPerM: '0',
        priceOutputPerM: '0',
      },
    ]);
  };

  const addMagnitudeProvider = () => {
    setProviders((rows) => [
      ...rows,
      {
        id: '',
        name: 'Magnitude (secours local)',
        baseUrl: 'http://127.0.0.1:10100/inference/v1',
        model: '',
        enabled: true,
        allowNoKey: false,
        apiKey: 'magnitude-local',
        hasKey: false,
        keyHint: '',
        clearKey: false,
        priceInputPerM: '0',
        priceOutputPerM: '0',
      },
    ]);
  };

  const addCatalogProvider = (id: string) => {
    const preset = (catalog?.providers || []).find((row) => row.id === id);
    if (!preset) return;
    setProviders((rows) => [
      ...rows,
      {
        id: '',
        name: `${preset.label} (secours)`,
        baseUrl: preset.baseUrl,
        model: preset.freeModels[0] || '',
        enabled: true,
        allowNoKey: preset.keyless,
        apiKey: '',
        hasKey: false,
        keyHint: '',
        clearKey: false,
        priceInputPerM: '0',
        priceOutputPerM: '0',
      },
    ]);
  };

  const catalogFor = (baseUrl: string) => {
    const url = String(baseUrl || '').trim();
    if (!url) return null;
    return (catalog?.providers || []).find((row) =>
      url.startsWith(row.baseUrl.replace('{account_id}', '')),
    ) || null;
  };

  const save = async () => {
    setSaving(true);
    try {
      const providerPayload: ProviderInput[] = providers.map((row) => ({
        id: row.id || undefined,
        name: row.name.trim(),
        baseUrl: row.baseUrl.trim(),
        model: row.model.trim(),
        enabled: row.enabled,
        allowNoKey: row.allowNoKey,
        priceInputPerM: numberValue(row.priceInputPerM || '0'),
        priceOutputPerM: numberValue(row.priceOutputPerM || '0'),
        ...(row.apiKey.trim() ? { apiKey: row.apiKey.trim() } : {}),
        ...(row.clearKey ? { clearKey: true } : {}),
      }));
      const next = await api.settings.save({
        allowedRoot,
        webEnabled,
        browserEnabled,
        browserAllowedDomains,
        shellEnabled,
        agentModel,
        agentMaxSteps: Math.round(numberValue(agentMaxSteps)),
        contextBudgetTokens: Math.round(numberValue(contextBudgetTokens)),
        weeklyBudgetUsd: numberValue(weeklyBudgetUsd),
        monthlyBudgetUsd: numberValue(monthlyBudgetUsd),
        priceInputPerM: numberValue(priceInputPerM),
        priceOutputPerM: numberValue(priceOutputPerM),
        evolutionEnabled,
        evolutionMaxCyclesPerDay: Math.round(numberValue(evolutionMaxCyclesPerDay)),
        notifyDesktop,
        autonomyMode,
        autonomyAllowDangerous,
        autonomyMaxCyclesPerDay: Math.round(numberValue(autonomyMaxCyclesPerDay)),
        contextControlEnabled,
        suggestionsEnabled,
        instinctObserverEnabled,
        riskGateMode,
        voiceSttUrl: voiceSttUrl.trim(),
        voiceSttEnabled,
        voiceTtsEnabled,
        voiceTtsEngine,
        voiceChatterboxUrl: voiceChatterboxUrl.trim(),
        voiceChatterboxModel,
        voiceChatterboxLanguage,
        voiceChatterboxExaggeration: numberValueOr(voiceChatterboxExaggeration, 0.5),
        voiceChatterboxCfgWeight: numberValueOr(voiceChatterboxCfgWeight, 0.5),
        voiceChatterboxTemperature: numberValueOr(voiceChatterboxTemperature, 0.8),
        voiceChatterboxReferencePath: voiceChatterboxReferencePath.trim(),
        voiceChatterboxCloningConsent,
        voiceChatterboxAutoFallback,
        providers: providerPayload,
      });
      applySettings(next);
      await refreshAux();
      push('Réglages agent enregistrés.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const checkChatterbox = async () => {
    setCheckingChatterbox(true);
    setChatterboxHealth('');
    try {
      const health = await api.freefall.voiceChatterboxHealth({ url: voiceChatterboxUrl.trim() });
      if (health.reachable) {
        setChatterboxHealth(
          `Pont joignable · ${health.service || 'chatterbox'}/v${health.version || 1} · Python ${health.installed ? 'installé' : 'non installé'} · watermark ${health.watermark || 'perth'} · modèles : ${(health.models || []).join(', ') || 'aucun'}`,
        );
      } else {
        setChatterboxHealth(`Pont injoignable : ${health.error || 'erreur locale'}`);
      }
    } catch (err) {
      setChatterboxHealth(`Diagnostic impossible : ${errorMessage(err)}`);
    } finally {
      setCheckingChatterbox(false);
    }
  };

  if (loading) {
    return <div className="h-40 animate-pulse rounded-2xl border border-line bg-panel" aria-hidden="true" />;
  }

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Bot className="h-4 w-4 text-neon" aria-hidden="true" /> Agent, sécurité et autonomie
      </h2>
      <p className="mb-4 text-sm text-ink-dim">
        L’agent lit et écrit seulement dans le dossier autorisé. Les actions sensibles demandent une
        confirmation, sauf en mode autonome si vous l’avez permis.
      </p>

      <div className="space-y-4">
        <div>
          <label htmlFor="agent-root" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Dossier de travail autorisé
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="agent-root"
              value={allowedRoot}
              onChange={(event) => setAllowedRoot(event.target.value)}
              placeholder="Choisissez un dossier"
              className={`${inputClass()} min-w-0 flex-1 font-mono text-xs`}
            />
            <button
              type="button"
              onClick={() => void pickFolder()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2"
            >
              <FolderOpen className="h-4 w-4" aria-hidden="true" /> Choisir
            </button>
          </div>
          <p className="mt-1.5 text-xs text-ink-dim">
            Cliquez sur « Enregistrer les réglages agent » après avoir choisi le dossier.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
            <input type="checkbox" checked={webEnabled} onChange={(event) => setWebEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
            <span>
              Recherche web et lecture de pages
              <span className="mt-0.5 block text-xs text-ink-dim">HTTPS public uniquement, sans contrôle robots.txt.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
            <input type="checkbox" checked={browserEnabled} onChange={(event) => setBrowserEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
            <span>
              Navigateur intégré caché
              <span className="mt-0.5 block text-xs text-ink-dim">Limité aux domaines autorisés ci-dessous.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
            <input type="checkbox" checked={shellEnabled} onChange={(event) => setShellEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
            <span>
              Shell (PowerShell)
              <span className="mt-0.5 block text-xs text-ink-dim">Toujours confirmé en mode manuel, délai maximum 120 s.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
            <input type="checkbox" checked={notifyDesktop} onChange={(event) => setNotifyDesktop(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
            <span>
              Notifications Windows
              <span className="mt-0.5 block text-xs text-ink-dim">Fin des tâches planifiées et autonomes.</span>
            </span>
          </label>
        </div>

        <div>
          <label htmlFor="agent-domains" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Domaines autorisés pour le navigateur
          </label>
          <input
            id="agent-domains"
            value={browserAllowedDomains}
            onChange={(event) => setBrowserAllowedDomains(event.target.value)}
            placeholder="example.com, docs.python.org, *"
            className={`${inputClass()} font-mono text-xs`}
          />
          <p className="mt-1 text-xs text-ink-dim">Séparés par des virgules. Les sous-domaines sont inclus. Utilisez * pour autoriser tous les sites publics (les adresses locales restent bloquées). Les clics et formulaires demandent toujours une confirmation humaine, même en mode autonome, et les sites visités sont notés dans Santé.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="agent-steps" className="mb-1.5 block text-xs font-semibold text-ink-dim">Étapes maximum</label>
            <input id="agent-steps" type="number" min={2} max={20} value={agentMaxSteps} onChange={(event) => setAgentMaxSteps(event.target.value)} className={`${inputClass()} font-mono`} />
          </div>
          <div>
            <label htmlFor="agent-context" className="mb-1.5 block text-xs font-semibold text-ink-dim">Budget de contexte (jetons)</label>
            <input id="agent-context" type="number" min={1500} max={32000} step={500} value={contextBudgetTokens} onChange={(event) => setContextBudgetTokens(event.target.value)} className={`${inputClass()} font-mono`} />
          </div>
          <div>
            <label htmlFor="agent-model" className="mb-1.5 block text-xs font-semibold text-ink-dim">Modèle par défaut (ID API)</label>
            <input id="agent-model" value={agentModel} onChange={(event) => setAgentModel(event.target.value)} placeholder="gpt-4o-mini" className={`${inputClass()} font-mono text-xs`} />
          </div>
        </div>

        <div className="border-t border-line pt-4">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-neon" aria-hidden="true" /> Freefall : risque et voix locale
          </h3>
          <p className="mb-3 text-xs text-ink-dim">
            Détecteur local de risque avant shell, navigateur et MCP (aucun appel modèle) : mode conseil ou blocage avec confirmation supplémentaire, sans remplacer HITL. La dictée envoie l’audio uniquement vers un serveur whisper.cpp local sur 127.0.0.1 ; la lecture vocale reste locale, sur clic « Lire » : synthèse Windows ou pont Chatterbox optionnel sur 127.0.0.1.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="risk-gate-mode" className="mb-1.5 block text-xs font-semibold text-ink-dim">Détecteur de risque Freefall</label>
              <select
                id="risk-gate-mode"
                value={riskGateMode}
                onChange={(event) => setRiskGateMode(event.target.value === 'off' || event.target.value === 'block' ? event.target.value : 'advise')}
                className={inputClass()}
              >
                <option value="off">Désactivé (off)</option>
                <option value="advise">Conseil : journaliser seulement (advise)</option>
                <option value="block">Blocage : confirmation supplémentaire (block)</option>
              </select>
            </div>
            <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
              <input type="checkbox" checked={voiceTtsEnabled} onChange={(event) => setVoiceTtsEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
              <span>
                Lecture vocale (sur clic « Lire »)
                <span className="mt-0.5 block text-xs text-ink-dim">Bouton « Lire » explicite ; synthèse locale Windows ou Chatterbox, aucun envoi cloud.</span>
              </span>
            </label>
            <div>
              <label htmlFor="voice-tts-engine" className="mb-1.5 block text-xs font-semibold text-ink-dim">Moteur de lecture vocale</label>
              <select
                id="voice-tts-engine"
                value={voiceTtsEngine}
                onChange={(event) => setVoiceTtsEngine(event.target.value === 'chatterbox' ? 'chatterbox' : 'system')}
                className={inputClass()}
              >
                <option value="system">Windows local (par défaut)</option>
                <option value="chatterbox">Chatterbox local (127.0.0.1, optionnel)</option>
              </select>
            </div>
            {voiceTtsEngine === 'chatterbox' && (
              <div className="rounded-xl border border-line bg-panel-2 p-3 sm:col-span-2">
                <p className="mb-3 text-xs text-ink-dim">
                  Pont Python optionnel <span className="font-mono">tools/chatterbox-bridge.py</span> (Chatterbox MIT, installation séparée{' '}
                  <span className="font-mono">pip install chatterbox-tts</span>). Rien n’est embarqué ni lancé automatiquement. Le watermark Perth de Chatterbox est conservé ; aucun envoi cloud, redirections refusées, texte limité à 3000 caractères.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="voice-chatterbox-url" className="mb-1.5 block text-xs font-semibold text-ink-dim">Adresse du pont Chatterbox local (127.0.0.1 uniquement)</label>
                    <input
                      id="voice-chatterbox-url"
                      value={voiceChatterboxUrl}
                      onChange={(event) => setVoiceChatterboxUrl(event.target.value)}
                      placeholder="http://127.0.0.1:8180"
                      className={`${inputClass()} font-mono text-xs`}
                    />
                  </div>
                  <div>
                    <label htmlFor="voice-chatterbox-model" className="mb-1.5 block text-xs font-semibold text-ink-dim">Modèle Chatterbox</label>
                    <select
                      id="voice-chatterbox-model"
                      value={voiceChatterboxModel}
                      onChange={(event) => {
                        const raw = event.target.value;
                        const next: 'multilingual' | 'turbo' | 'nano' | 'original' = raw === 'turbo' || raw === 'nano' || raw === 'original' ? raw : 'multilingual';
                        setVoiceChatterboxModel(next);
                        if (next !== 'multilingual') setVoiceChatterboxLanguage('en');
                      }}
                      className={inputClass()}
                    >
                      <option value="multilingual">Multilingual (23 langues, français)</option>
                      <option value="turbo">Turbo (anglais, tags [laugh], [chuckle], [cough])</option>
                      <option value="nano">Nano (anglais, CPU si disponible)</option>
                      <option value="original">Original (anglais)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="voice-chatterbox-language" className="mb-1.5 block text-xs font-semibold text-ink-dim">Langue (Multilingual)</label>
                    <select
                      id="voice-chatterbox-language"
                      value={voiceChatterboxLanguage}
                      onChange={(event) => setVoiceChatterboxLanguage(event.target.value)}
                      disabled={voiceChatterboxModel !== 'multilingual'}
                      className={`${inputClass()} disabled:opacity-50`}
                    >
                      {CHATTERBOX_LANGUAGES.map((row) => (
                        <option key={row.code} value={row.code}>{row.label} ({row.code})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="voice-chatterbox-exaggeration" className="mb-1.5 block text-xs font-semibold text-ink-dim">Exagération (0 à 1)</label>
                    <input id="voice-chatterbox-exaggeration" type="number" min={0} max={1} step={0.05} value={voiceChatterboxExaggeration} onChange={(event) => setVoiceChatterboxExaggeration(event.target.value)} className={`${inputClass()} font-mono`} />
                  </div>
                  <div>
                    <label htmlFor="voice-chatterbox-cfg" className="mb-1.5 block text-xs font-semibold text-ink-dim">CFG (0 à 1)</label>
                    <input id="voice-chatterbox-cfg" type="number" min={0} max={1} step={0.05} value={voiceChatterboxCfgWeight} onChange={(event) => setVoiceChatterboxCfgWeight(event.target.value)} className={`${inputClass()} font-mono`} />
                  </div>
                  <div>
                    <label htmlFor="voice-chatterbox-temperature" className="mb-1.5 block text-xs font-semibold text-ink-dim">Température (0,05 à 1,5)</label>
                    <input id="voice-chatterbox-temperature" type="number" min={0.05} max={1.5} step={0.05} value={voiceChatterboxTemperature} onChange={(event) => setVoiceChatterboxTemperature(event.target.value)} className={`${inputClass()} font-mono`} />
                  </div>
                  <p className="text-[11px] text-ink-dim sm:col-span-2">
                    Turbo et Nano ignorent Exagération et CFG. Les tags paralinguistiques [laugh], [chuckle] et [cough] s’écrivent dans le texte lu.
                  </p>
                  <div className="sm:col-span-2">
                    <label htmlFor="voice-chatterbox-reference" className="mb-1.5 block text-xs font-semibold text-ink-dim">Référence vocale optionnelle (fichier audio dans le dossier autorisé)</label>
                    <input
                      id="voice-chatterbox-reference"
                      value={voiceChatterboxReferencePath}
                      onChange={(event) => setVoiceChatterboxReferencePath(event.target.value)}
                      placeholder="C:/travail/voix-reference.wav"
                      className={`${inputClass()} font-mono text-xs`}
                    />
                  </div>
                  <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel p-3 text-xs sm:col-span-2">
                    <input type="checkbox" checked={voiceChatterboxCloningConsent} onChange={(event) => setVoiceChatterboxCloningConsent(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
                    <span>
                      Je confirme avoir le droit d’utiliser cette voix pour le clonage.
                      <span className="mt-0.5 block text-[11px] text-ink-dim">Consentement obligatoire avant toute référence vocale ; le pont refuse un fichier hors du dossier autorisé (10 Mo maximum, wav, mp3, flac, ogg ou m4a). Le watermark Perth reste appliqué.</span>
                    </span>
                  </label>
                  <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel p-3 text-xs sm:col-span-2">
                    <input type="checkbox" checked={voiceChatterboxAutoFallback} onChange={(event) => setVoiceChatterboxAutoFallback(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
                    <span>
                      Repli automatique sur la synthèse Windows si Chatterbox échoue.
                      <span className="mt-0.5 block text-[11px] text-ink-dim">Le repli reste local et n’a lieu qu’après un clic explicite « Lire ».</span>
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => void checkChatterbox()}
                      disabled={checkingChatterbox}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-dim transition hover:bg-panel hover:text-ink disabled:opacity-50"
                    >
                      {checkingChatterbox && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                      Tester le pont Chatterbox
                    </button>
                    <span className="text-[11px] text-ink-dim">
                      Lancement local : python tools/chatterbox-bridge.py --port 8180 --allowed-root &quot;dossier autorisé&quot;
                    </span>
                  </div>
                  {chatterboxHealth && (
                    <p className="rounded-lg border border-line bg-panel px-2.5 py-1.5 text-[11px] text-ink-dim sm:col-span-2">{chatterboxHealth}</p>
                  )}
                </div>
              </div>
            )}
            <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm sm:col-span-2">
              <input type="checkbox" checked={voiceSttEnabled} onChange={(event) => setVoiceSttEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
              <span>
                Dictée locale (whisper.cpp optionnel)
                <span className="mt-0.5 block text-xs text-ink-dim">Bouton micro dans Chat et Agent. Consentement micro demandé, serveur whisper.cpp externe sur 127.0.0.1 uniquement, 60 s et 8 Mo maximum, aucune donnée cloud.</span>
              </span>
            </label>
            <div className="sm:col-span-2">
              <label htmlFor="voice-stt-url" className="mb-1.5 block text-xs font-semibold text-ink-dim">Adresse du serveur whisper.cpp local (127.0.0.1 uniquement)</label>
              <input
                id="voice-stt-url"
                value={voiceSttUrl}
                onChange={(event) => setVoiceSttUrl(event.target.value)}
                placeholder="http://127.0.0.1:8178/inference"
                className={`${inputClass()} font-mono text-xs`}
              />
            </div>
          </div>
        </div>

        <div className="border-t border-line pt-4">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-neon" aria-hidden="true" /> Mode autonome et auto-évolution
          </h3>
          <p className="mb-3 text-xs text-ink-dim">Le mode autonome enchaîne plusieurs cycles. Les actions dangereuses restent interdites sauf autorisation explicite.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
              <input type="checkbox" checked={autonomyMode} onChange={(event) => setAutonomyMode(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
              <span>Activer le mode autonome<span className="mt-0.5 block text-xs text-ink-dim">Nécessaire pour lancer et reprendre une mission autonome.</span></span>
            </label>
            <label className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 text-sm">
              <input type="checkbox" checked={autonomyAllowDangerous} onChange={(event) => setAutonomyAllowDangerous(event.target.checked)} className="mt-0.5 h-4 w-4 accent-rose-400" />
              <span>Autoriser les outils dangereux en autonome<span className="mt-0.5 block text-xs text-rose-200">Inclut le shell et les suppressions sans boîte de confirmation.</span></span>
            </label>
            <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
              <input type="checkbox" checked={evolutionEnabled} onChange={(event) => setEvolutionEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
              <span>Auto-évolution autonome<span className="mt-0.5 block text-xs text-ink-dim">Applique automatiquement les notes, compétences, commandes et tous les réglages, y compris les règles HITL, le périmètre, la signature HMAC et la sécurité. Audit et retrait conservés.</span></span>
            </label>
            <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
              <input type="checkbox" checked={contextControlEnabled} onChange={(event) => setContextControlEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
              <span>Contexte piloté par l’outil<span className="mt-0.5 block text-xs text-ink-dim">Autorise context_manage : épingler, retirer ou compacter le contexte de travail uniquement.</span></span>
            </label>
            <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
              <input type="checkbox" checked={suggestionsEnabled} onChange={(event) => setSuggestionsEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
              <span>Suggestions de question suivante<span className="mt-0.5 block text-xs text-ink-dim">Appel séparé sans outil, mis en cache ; le coût est affiché à part.</span></span>
            </label>
            <label className="flex items-start gap-2.5 rounded-xl border border-line bg-panel-2 p-3 text-sm">
              <input type="checkbox" checked={instinctObserverEnabled} onChange={(event) => setInstinctObserverEnabled(event.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
              <span>Observateur d’instincts LLM<span className="mt-0.5 block text-xs text-ink-dim">Appel séparé sans outil, désactivé par défaut ; coût affiché, aucune action automatique.</span></span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="auto-day" className="mb-1.5 block text-xs font-semibold text-ink-dim">Cycles autonomes / jour</label>
                <input id="auto-day" type="number" min={1} max={1000} value={autonomyMaxCyclesPerDay} onChange={(event) => setAutonomyMaxCyclesPerDay(event.target.value)} className={`${inputClass()} font-mono`} />
              </div>
              <div>
                <label htmlFor="evo-day" className="mb-1.5 block text-xs font-semibold text-ink-dim">Cycles évolution / jour</label>
                <input id="evo-day" type="number" min={1} max={1000} value={evolutionMaxCyclesPerDay} onChange={(event) => setEvolutionMaxCyclesPerDay(event.target.value)} className={`${inputClass()} font-mono`} />
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-line pt-4">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <Route className="h-4 w-4 text-neon" aria-hidden="true" /> Budget en argent et prix
          </h3>
          <p className="mb-3 text-xs text-ink-dim">
            Coût = jetons d’entrée × prix d’entrée / million + jetons de sortie × prix de sortie / million.
            0 = pas de plafond hebdomadaire ou mensuel. Les routes locales Magnitude (et Ollama)
            sont toujours facturées 0 $ et leurs jetons sont comptés à part.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="budget-week" className="mb-1.5 block text-xs font-semibold text-ink-dim">Plafond semaine (USD)</label>
              <input id="budget-week" type="number" min={0} step="0.01" value={weeklyBudgetUsd} onChange={(event) => setWeeklyBudgetUsd(event.target.value)} className={`${inputClass()} font-mono`} />
            </div>
            <div>
              <label htmlFor="budget-month" className="mb-1.5 block text-xs font-semibold text-ink-dim">Plafond mois (USD)</label>
              <input id="budget-month" type="number" min={0} step="0.01" value={monthlyBudgetUsd} onChange={(event) => setMonthlyBudgetUsd(event.target.value)} className={`${inputClass()} font-mono`} />
            </div>
            <div>
              <label htmlFor="price-in" className="mb-1.5 block text-xs font-semibold text-ink-dim">Prix entrée ($ / million de jetons)</label>
              <input id="price-in" type="number" min={0} step="0.01" value={priceInputPerM} onChange={(event) => setPriceInputPerM(event.target.value)} className={`${inputClass()} font-mono`} />
            </div>
            <div>
              <label htmlFor="price-out" className="mb-1.5 block text-xs font-semibold text-ink-dim">Prix sortie ($ / million de jetons)</label>
              <input id="price-out" type="number" min={0} step="0.01" value={priceOutputPerM} onChange={(event) => setPriceOutputPerM(event.target.value)} className={`${inputClass()} font-mono`} />
            </div>
          </div>
          {budget && (
            <div className="mt-3 grid gap-2 rounded-xl border border-line bg-panel-2 p-3 text-xs sm:grid-cols-2">
              <p>
                Semaine {budget.weekKey} : <span className="font-mono text-neon">{budget.weekUsd.toFixed(4)} $</span>
                {budget.weeklyLimitUsd > 0 ? ` / ${budget.weeklyLimitUsd.toFixed(2)} $` : ' (sans plafond)'}
              </p>
              <p>
                Mois {budget.monthKey} : <span className="font-mono text-neon">{budget.monthUsd.toFixed(4)} $</span>
                {budget.monthlyLimitUsd > 0 ? ` / ${budget.monthlyLimitUsd.toFixed(2)} $` : ' (sans plafond)'}
              </p>
              {(budget.localTokensWeek !== undefined || budget.localTokensMonth !== undefined) && (
                <p className="sm:col-span-2">
                  Jetons locaux : semaine{' '}
                  <span className="font-mono text-ink">{(budget.localTokensWeek ?? 0).toLocaleString('fr-FR')}</span>
                  {' · '}mois{' '}
                  <span className="font-mono text-ink">{(budget.localTokensMonth ?? 0).toLocaleString('fr-FR')}</span>
                  {' · '}coût local 0,00 $
                </p>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-line pt-4">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4 text-neon" aria-hidden="true" /> Routeur multi-clés et fournisseurs de secours
          </h3>
          <p className="mb-3 text-xs text-ink-dim">
            L’agent essaie d’abord le fournisseur principal, puis chaque fournisseur de secours activé.
            Les clés sont chiffrées par Windows et absentes de l’export chiffré. Une sauvegarde
            complète contient la clé chiffrée.
          </p>
          <div className="space-y-3">
            {providers.map((row, index) => (
              <div key={`${row.id || 'new'}-${index}`} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-ink-dim">Fournisseur de secours {index + 1}</span>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs">
                      <input type="checkbox" checked={row.enabled} onChange={(event) => updateProvider(index, { enabled: event.target.checked })} className="h-3.5 w-3.5 accent-cyan-400" /> Activé
                    </label>
                    <button
                      type="button"
                      onClick={() => setProviders((rows) => rows.filter((_item, at) => at !== index))}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2 py-1 text-xs text-rose-200 transition hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Retirer
                    </button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input value={row.name} aria-label={`Nom du fournisseur de secours ${index + 1}`} onChange={(event) => updateProvider(index, { name: event.target.value })} placeholder="Nom" className={inputClass()} />
                  <input value={row.model} aria-label={`Modèle API du fournisseur de secours ${index + 1}`} onChange={(event) => updateProvider(index, { model: event.target.value })} placeholder="Modèle API (ex : gpt-4o-mini)" className={`${inputClass()} font-mono text-xs`} />
                  <input value={row.baseUrl} aria-label={`Adresse API du fournisseur de secours ${index + 1}`} onChange={(event) => updateProvider(index, { baseUrl: event.target.value })} placeholder="https://…/v1" className={`${inputClass()} font-mono text-xs sm:col-span-2`} />
                  <input
                    type="password"
                    aria-label={`Clé API du fournisseur de secours ${index + 1}`}
                    value={row.apiKey}
                    onChange={(event) => updateProvider(index, { apiKey: event.target.value, clearKey: false })}
                    placeholder={row.allowNoKey ? 'Aucune clé (allowNoKey activé)' : row.hasKey ? `Clé enregistrée ${row.keyHint} (laisser vide pour garder)` : 'Clé API'}
                    autoComplete="off"
                    className={`${inputClass()} font-mono text-xs sm:col-span-2`}
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    aria-label={`Prix entrée par million du fournisseur de secours ${index + 1}`}
                    value={row.priceInputPerM}
                    onChange={(event) => updateProvider(index, { priceInputPerM: event.target.value })}
                    placeholder="Prix entrée ($/M), 0 pour gratuit"
                    className={`${inputClass()} font-mono text-xs`}
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    aria-label={`Prix sortie par million du fournisseur de secours ${index + 1}`}
                    value={row.priceOutputPerM}
                    onChange={(event) => updateProvider(index, { priceOutputPerM: event.target.value })}
                    placeholder="Prix sortie ($/M), 0 pour gratuit"
                    className={`${inputClass()} font-mono text-xs`}
                  />
                </div>
                <label className="mt-2 flex items-center gap-2 text-xs text-ink-dim">
                  <input type="checkbox" checked={row.allowNoKey} onChange={(event) => updateProvider(index, { allowNoKey: event.target.checked })} className="h-3.5 w-3.5 accent-cyan-400" />
                  Autoriser sans clé (allowNoKey)
                </label>
                {catalogFor(row.baseUrl)?.warning && (
                  <p className="mt-2 text-xs text-amber-200">{catalogFor(row.baseUrl)?.warning}</p>
                )}
                {row.hasKey && (
                  <label className="mt-2 flex items-center gap-2 text-xs text-ink-dim">
                    <input type="checkbox" checked={row.clearKey} onChange={(event) => updateProvider(index, { clearKey: event.target.checked, apiKey: '' })} className="h-3.5 w-3.5 accent-rose-400" />
                    Effacer la clé enregistrée pour ce fournisseur
                  </label>
                )}
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={addProvider}
                disabled={providers.length >= 8}
                className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter un fournisseur
              </button>
              <button
                type="button"
                onClick={addMagnitudeProvider}
                disabled={providers.length >= 8}
                className="inline-flex items-center gap-2 rounded-lg border border-neon/40 bg-neon/5 px-3 py-2 text-sm text-neon transition hover:bg-neon/10 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden="true" /> Ajouter Magnitude (secours local)
              </button>
              <select
                aria-label="Ajouter un secours gratuit"
                value=""
                onChange={(event) => addCatalogProvider(event.target.value)}
                disabled={providers.length >= 8 || !catalog?.providers?.length}
                className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm text-ink disabled:opacity-40"
              >
                <option value="">Ajouter un secours gratuit…</option>
                {(catalog?.providers || []).map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.label}{provider.keyless ? ' (sans clé)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {routes && (
            <p className="mt-3 font-mono text-[11px] text-ink-dim">
              Routes actives : {routes.count} · {routes.routes.map((route) => `${route.label} (${route.model || 'modèle à définir'})`).join(' → ') || 'aucune'}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-xs text-ink-dim">
          {settings?.hasKey ? 'Clé principale enregistrée.' : 'Aucune clé principale.'}
        </p>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
        >
          {saving ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
          {saving ? 'Enregistrement…' : 'Enregistrer les réglages agent'}
        </button>
      </div>
    </section>
  );
}
