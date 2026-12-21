import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Download,
  FolderOpen,
  HardDrive,
  KeyRound,
  LoaderCircle,
  Plug,
  Search,
  ShieldCheck,
} from 'lucide-react';
import BrandMark from '../components/BrandMark';
import ExternalToolsSetup from '../components/ExternalToolsSetup';
import LocalBackups from '../components/LocalBackups';
import { useToast } from '../components/toast-context';
import {
  BRAIN_DEFAULT_MB,
  BRAIN_MAX_MB,
  BRAIN_MIN_MB,
  BRAIN_PRESETS,
  formatBrainSize,
  mergeProviderPresets,
  parseBrainSize,
  PROVIDERS,
} from '../lib/constants';
import type { BrainUnit, ProviderPreset } from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import type { MemoryStatus, ProviderCatalog, Specialty } from '../lib/types';



function isMagnitudeBase(value: string): boolean {
  return /\/inference\/v1\/?$/i.test(value.trim());
}

function providerLabel(baseUrl: string, presets: ProviderPreset[]): string {
  const preset = presets.find((p) => p.baseUrl && baseUrl.startsWith(p.baseUrl.replace('{account_id}', '')));
  if (preset) return preset.label;
  try {
    return new URL(baseUrl).hostname.replace(/^www\./, '');
  } catch {
    return 'Fournisseur';
  }
}

export default function Setup({ onComplete }: { onComplete: () => void }) {
  const { push } = useToast();
  const [baseUrl, setBaseUrl] = useState(PROVIDERS[0].baseUrl);
  const [apiKey, setApiKey] = useState('');
  const [allowNoKey, setAllowNoKey] = useState(false);
  const [catalog, setCatalog] = useState<ProviderCatalog | null>(null);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [engine, setEngine] = useState<{ ready: boolean; busy?: boolean; error?: string } | null>(null);
  const [parallelHint, setParallelHint] = useState<number | null>(null);
  const [available, setAvailable] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const [manual, setManual] = useState('');
  const [memory, setMemory] = useState<MemoryStatus | null>(null);
  const [vaultPath, setVaultPath] = useState('');
  const [sizeValue, setSizeValue] = useState(String(BRAIN_DEFAULT_MB));
  const [sizeUnit, setSizeUnit] = useState<BrainUnit>('Mo');
  const [pickingFolder, setPickingFolder] = useState(false);
  const [installingObsidian, setInstallingObsidian] = useState(false);
  const [obsidianNote, setObsidianNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const limitMb = parseBrainSize(sizeValue, sizeUnit);
  const providerOptions = useMemo(() => mergeProviderPresets(catalog), [catalog]);
  const matchedProvider = useMemo(
    () => providerOptions.find((p) => p.baseUrl && baseUrl.trim().startsWith(p.baseUrl.replace('{account_id}', ''))) || null,
    [baseUrl, providerOptions],
  );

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
    let alive = true;
    api.memory
      .status()
      .then((status) => {
        if (!alive) return;
        setMemory(status);
        setVaultPath((current) => current || status.defaultVault);
      })
      .catch(() => {
        /* le dossier par défaut sera résolu par le noyau */
      });
    return () => {
      alive = false;
    };
  }, []);

  const detectMagnitude = useCallback(async (url: string, key: string) => {
    setEngine({ ready: false, busy: true });
    try {
      const status = await api.magnitude.status({
        baseUrl: url,
        ...(key ? { apiKey: key } : {}),
      });
      if (!status.engineReady) {
        setEngine({ ready: false, error: status.healthError || 'absent' });
        setAvailable([]);
        return;
      }
      setEngine({ ready: true });
      setAvailable(status.models);
      setSelected((current) => {
        const kept = current.filter((id) => status.models.includes(id));
        if (kept.length > 0) return kept;
        return [...status.models];
      });
      setTestError(
        status.models.length === 0
          ? 'Le service répond mais ne liste aucun modèle. Ajoutez un identifiant à la main.'
          : null,
      );
      api.magnitude
        .parallel()
        .then((advice) => setParallelHint(advice.recommended))
        .catch(() => {});
    } catch (err) {
      setEngine({ ready: false, error: errorMessage(err) });
    }
  }, []);

  useEffect(() => {
    const url = baseUrl.trim();
    if (!isMagnitudeBase(url)) return;
    const key = apiKey.trim();
    const timer = window.setTimeout(() => {
      void detectMagnitude(url, key);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [apiKey, baseUrl, detectMagnitude]);

  const applyBrainPreset = (value: string, unit: BrainUnit) => {
    setSizeValue(value);
    setSizeUnit(unit);
  };

  const chooseBrainFolder = async () => {
    setPickingFolder(true);
    setError(null);
    try {
      const result = await api.memory.pickFolder();
      if (!result.canceled && result.vault) setVaultPath(result.vault);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPickingFolder(false);
    }
  };

  const installObsidian = async () => {
    setInstallingObsidian(true);
    setObsidianNote(null);
    try {
      const result = await api.memory.install();
      const status = await api.memory.status().catch(() => null);
      if (status) setMemory(status);
      else if (result.installed) {
        setMemory((current) => (current ? { ...current, installed: true } : current));
      }
      if (result.installed) {
        setObsidianNote({ tone: 'ok', text: 'Obsidian est installé.' });
      } else {
        setObsidianNote({
          tone: 'error',
          text:
            result.error ||
            'Installation impossible. Vous pouvez continuer sans Obsidian et l’installer plus tard.',
        });
      }
    } catch (err) {
      setObsidianNote({
        tone: 'error',
        text: `${errorMessage(err)} Vous pouvez continuer sans Obsidian.`,
      });
    } finally {
      setInstallingObsidian(false);
    }
  };

  const filtered = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return available;
    return available.filter((id) => id.toLowerCase().includes(needle));
  }, [available, filter]);

  const toggle = (id: string) => {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      return [...current, id];
    });
  };

  const test = async () => {
    setTesting(true);
    setTestError(null);
    try {
      const result = await api.settings.test({ baseUrl: baseUrl.trim(), apiKey, allowNoKey });
      if (result.models.length === 0) {
        setTestError(
          'Le service répond mais ne liste aucun modèle. Ajoutez un identifiant à la main.',
        );
      }
      setAvailable(result.models);
      setSelected([...result.models]);
    } catch (err) {
      setTestError(errorMessage(err));
      setAvailable([]);
    } finally {
      setTesting(false);
    }
  };

  const addManual = () => {
    const id = manual.trim();
    if (!id) return;
    if (!available.includes(id)) setAvailable((current) => [id, ...current]);
    if (!selected.includes(id)) {
      setSelected((current) => [...current, id]);
    }
    setManual('');
  };

  const start = async () => {
    setError(null);
    if (!apiKey.trim() && !allowNoKey) {
      setError('Saisissez une clé API ou cochez explicitement « Autoriser sans clé » (allowNoKey).');
      return;
    }
    if (selected.length === 0) {
      setError('Sélectionnez au moins un modèle.');
      return;
    }
    const brainLimitMb = parseBrainSize(sizeValue, sizeUnit);
    if (brainLimitMb === null) {
      setError(
        `Choisissez une taille de cerveau entre ${BRAIN_MIN_MB} Mo et ${formatBrainSize(BRAIN_MAX_MB)}.`,
      );
      return;
    }
    const vault = (vaultPath || memory?.defaultVault || '').trim();
    if (!vault) {
      setError('Choisissez le dossier du cerveau.');
      return;
    }
    setSaving(true);
    try {
      const provider = providerLabel(baseUrl.trim(), providerOptions);
      const hint = matchedProvider?.maxParallelHint || parallelHint;
      const localParallel = hint
        ? Math.max(1, Math.min(hint, selected.length))
        : Math.min(4, selected.length);
      const magnitudeBase = isMagnitudeBase(baseUrl);
      const remoteMagnitudeKey = magnitudeBase && apiKey.trim() !== 'magnitude-local' ? apiKey.trim() : '';
      await api.settings.completeSetup({
        settings: {
          baseUrl: baseUrl.trim(),
          apiKey: apiKey.trim(),
          allowNoKey,
          ...(magnitudeBase
            ? {
                magnitudeBaseUrl: baseUrl.trim(),
                ...(remoteMagnitudeKey ? { magnitudeRemoteKey: remoteMagnitudeKey } : {}),
              }
            : {}),
          maxParallel: localParallel,
          onboardingDone: true,
          obsidianEnabled: true,
          obsidianVault: vault,
          brainLimitMb,
          obsidianPrompted: true,
        },
        models: selected.map((id) => ({
          name: id,
          provider,
          api_model: id,
          specialty: 'general' as Specialty,
          temperature: 0.4,
        })),
      });
      push('Configuration enregistrée.', 'success');
      onComplete();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <BrandMark className="h-12 w-12 shrink-0" />
        <div>
          <h1 className="text-xl font-bold">Bienvenue dans NEXUS-01</h1>
          <p className="text-sm text-ink-dim">
            Quatre étapes, puis l'agent interroge vos vrais modèles.
          </p>
        </div>
      </div>

      <div className="mb-5">
        <ExternalToolsSetup />
      </div>

      <div className="mb-5">
        <LocalBackups />
      </div>

      <ol className="space-y-4">
        <li className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <Plug className="h-4 w-4 text-neon" aria-hidden="true" /> 1. Fournisseur
          </h2>
          <p className="mb-3 text-sm text-ink-dim">
            Tout service compatible avec l'API OpenAI convient.
          </p>
          <div className="mb-3 flex flex-wrap gap-2">
            {providerOptions.map((provider) => (
              <button
                key={provider.label}
                type="button"
                onClick={() => {
                  setBaseUrl(provider.baseUrl);
                  setAllowNoKey(provider.keyless === true);
                  if (provider.defaultKey) setApiKey(provider.defaultKey);
                  else if (provider.keyless || apiKey === 'magnitude-local') setApiKey('');
                  setParallelHint(provider.maxParallelHint || null);
                  setAvailable([]);
                  setSelected([]);
                  setTestError(null);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs transition ${
                  provider.baseUrl && baseUrl === provider.baseUrl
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
          {engine && isMagnitudeBase(baseUrl) && (
            <div className="mb-3 space-y-1.5">
              <p
                role="status"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  engine.ready
                    ? 'border-neon-lime/30 bg-neon-lime/10 text-neon-lime'
                    : 'border-amber-400/30 bg-amber-400/10 text-amber-300'
                }`}
              >
                {engine.busy ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : engine.ready ? (
                  <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <CircleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {engine.busy
                  ? 'Détection du moteur Magnitude…'
                  : engine.ready
                    ? 'Moteur Magnitude prêt'
                    : 'Moteur Magnitude absent'}
              </p>
              {!engine.busy && engine.ready && (
                <p className="text-xs text-ink-dim">
                  {available.length} modèle(s) détecté(s) via /health et /inference/v1/models.
                  Premier appel long si aucun modèle n’est chargé : chargez-le ensuite dans
                  Paramètres → Moteur local.
                </p>
              )}
            </div>
          )}
          <label htmlFor="setup-base" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Adresse de l'API
          </label>
          <input
            id="setup-base"
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="https://api.openai.com/v1"
            spellCheck={false}
            className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
          />
        </li>

        <li className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4 text-neon" aria-hidden="true" /> 2. Clé API
          </h2>
          <p className="mb-3 flex items-start gap-1.5 text-sm text-ink-dim">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-neon-lime" aria-hidden="true" />
            La clé est chiffrée par Windows et reste sur cet ordinateur. Elle ne part que vers le
            fournisseur choisi.
          </p>
          <label htmlFor="setup-key" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Clé secrète
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="setup-key"
              type="password"
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
              placeholder={allowNoKey ? 'Aucune clé (allowNoKey activé)' : 'sk-…'}
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
            />
            <button
              type="button"
              onClick={() => void test()}
              disabled={testing || (!apiKey.trim() && !allowNoKey)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-neon/50 disabled:opacity-40"
            >
              {testing ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plug className="h-4 w-4" aria-hidden="true" />
              )}
              {testing ? 'Test…' : 'Tester'}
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
          {testError && (
            <p role="alert" className="mt-2 flex items-start gap-2 text-sm text-rose-300">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {testError}
            </p>
          )}
        </li>

        <li className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <Search className="h-4 w-4 text-neon" aria-hidden="true" /> 3. Modèles
          </h2>
          <p className="mb-3 text-sm text-ink-dim">
            Tous les modèles détectés sont sélectionnés par défaut. Deux minimum pour un classement par un modèle juge ; les nouveaux modèles disponibles seront ajoutés automatiquement.
          </p>

          {available.length > 8 && (
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filtrer les modèles…"
              aria-label="Filtrer les modèles"
              className="mb-2 w-full rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm focus:border-neon/60"
            />
          )}

          {available.length > 0 ? (
            <ul className="mb-3 max-h-52 space-y-1 overflow-y-auto rounded-xl border border-line bg-panel-2 p-2">
              {filtered.map((id) => {
                const checked = selected.includes(id);
                return (
                  <li key={id}>
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-panel">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(id)}
                        className="h-4 w-4 accent-cyan-400"
                      />
                      <span className="min-w-0 flex-1 truncate font-mono text-xs">{id}</span>
                      {checked && (
                        <CircleCheck className="h-3.5 w-3.5 text-neon-lime" aria-hidden="true" />
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mb-3 rounded-xl border border-dashed border-line bg-panel-2/60 px-3 py-4 text-sm text-ink-dim">
              Testez la clé pour charger la liste, ou saisissez un identifiant de modèle.
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={manual}
              onChange={(event) => setManual(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addManual();
                }
              }}
              placeholder="Identifiant exact, ex. gpt-4o-mini"
              aria-label="Identifiant du modèle à ajouter"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
            />
            <button
              type="button"
              onClick={addManual}
              disabled={!manual.trim()}
              className="rounded-xl border border-line px-4 py-2.5 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              Ajouter
            </button>
          </div>

          <p className="mt-3 font-mono text-xs text-ink-dim">
            {selected.length} modèle(s) sélectionné(s)
          </p>
        </li>

        <li className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
            <HardDrive className="h-4 w-4 text-neon" aria-hidden="true" /> 4. Cerveau
          </h2>
          <p className="mb-3 text-sm text-ink-dim">
            Choisissez le dossier et l'espace alloué au cerveau. L'agent y écrit seul ses tâches et
            ses échanges, puis relit ses notes avant de répondre.
          </p>

          <label
            htmlFor="setup-brain-folder"
            className="mb-1.5 block text-xs font-semibold text-ink-dim"
          >
            Dossier du cerveau
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="setup-brain-folder"
              value={vaultPath}
              onChange={(event) => setVaultPath(event.target.value)}
              placeholder={memory?.defaultVault ?? 'Documents\\OmniAgent_Brain'}
              spellCheck={false}
              className="min-w-0 flex-1 rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-xs focus:border-neon/60"
            />
            <button
              type="button"
              onClick={() => void chooseBrainFolder()}
              disabled={pickingFolder || saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-panel-2 px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-neon/50 disabled:opacity-40"
            >
              {pickingFolder ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <FolderOpen className="h-4 w-4" aria-hidden="true" />
              )}
              Choisir un dossier
            </button>
          </div>
          {memory?.defaultVault && (
            <p className="mt-1.5 break-all text-xs text-ink-dim">
              Par défaut : {memory.defaultVault}
            </p>
          )}

          <p className="mb-1.5 mt-4 block text-xs font-semibold text-ink-dim">Espace alloué</p>
          <div className="mb-3 flex flex-wrap gap-2">
            {BRAIN_PRESETS.map((preset) => {
              const active = limitMb === preset.mb;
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
                htmlFor="setup-brain-size"
                className="mb-1.5 block text-xs font-semibold text-ink-dim"
              >
                Valeur libre
              </label>
              <input
                id="setup-brain-size"
                type="number"
                min="0"
                step="any"
                value={sizeValue}
                onChange={(event) => setSizeValue(event.target.value)}
                className="w-32 rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
              />
            </div>
            <select
              aria-label="Unité de taille du cerveau"
              value={sizeUnit}
              onChange={(event) => setSizeUnit(event.target.value as BrainUnit)}
              className="rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60"
            >
              <option value="Mo">Mo</option>
              <option value="Go">Go</option>
            </select>
            <p className="pb-2.5 text-xs text-ink-dim">
              {limitMb === null
                ? `Entre ${BRAIN_MIN_MB} Mo et ${formatBrainSize(BRAIN_MAX_MB)}`
                : `Soit ${formatBrainSize(limitMb)}`}
            </p>
          </div>
          <p className="mt-2 text-xs text-ink-dim">
            Le dossier, l'index et les sous-dossiers sont créés au démarrage de l'agent. Les notes
            restent en clair sur ce disque.
          </p>

          <div className="mt-4 border-t border-line pt-4">
            {memory?.installed ? (
              <p className="flex items-center gap-2 text-xs text-neon-lime">
                <CircleCheck className="h-4 w-4" aria-hidden="true" /> Obsidian est installé sur ce
                Windows.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void installObsidian()}
                  disabled={installingObsidian || saving}
                  className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-50"
                >
                  {installingObsidian ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden="true" />
                  )}
                  {installingObsidian ? 'Installation…' : 'Installer Obsidian'}
                </button>
                <span className="text-xs text-ink-dim">
                  Facultatif. Le cerveau fonctionne sans Obsidian, qui sert à lire les notes.
                </span>
              </div>
            )}
            {obsidianNote && (
              <p
                role={obsidianNote.tone === 'error' ? 'alert' : 'status'}
                className={`mt-2 flex items-start gap-2 text-xs ${
                  obsidianNote.tone === 'error' ? 'text-amber-200' : 'text-neon-lime'
                }`}
              >
                {obsidianNote.tone === 'error' ? (
                  <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                {obsidianNote.text}
              </p>
            )}
          </div>
        </li>
      </ol>

      {error && (
        <p
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => void start()}
        disabled={saving}
        className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-neon px-5 py-3 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
      >
        {saving ? (
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        )}
        {saving ? 'Enregistrement…' : "Démarrer l'agent"}
      </button>
    </div>
  );
}
