import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CircleAlert,
  Copy,
  Cpu,
  Download,
  FolderPlus,
  HardDriveDownload,
  LoaderCircle,
  MemoryStick,
  Play,
  RefreshCw,
  Search,
  Square,
  Trash2,
  TriangleAlert,
  UploadCloud,
} from 'lucide-react';
import { ConfirmDialog } from './Modal';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import type {
  MagnitudeMemorySetPayload,
  MagnitudeParallel,
  MagnitudeRecommendation,
  MagnitudeStatus,
  SettingsView,
} from '../lib/types';

type Row = Record<string, unknown>;

function asRow(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {};
}

function text(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function rowsFrom(action: unknown, preferred: string[] = []): Row[] {
  const data = asRow(action).data;
  if (Array.isArray(data)) return data.map((item) => (typeof item === 'object' && item ? asRow(item) : { name: text(item) }));
  const obj = asRow(data);
  for (const key of [...preferred, 'models', 'results', 'folders', 'devices', 'items', 'downloads', 'recommendations']) {
    if (Array.isArray(obj[key])) {
      return (obj[key] as unknown[]).map((item) => (typeof item === 'object' && item ? asRow(item) : { name: text(item) }));
    }
  }
  return [];
}

function pretty(value: unknown): string {
  if (value === null || value === undefined) return '';
  try {
    const raw = JSON.stringify(value, null, 2);
    return raw.length > 2400 ? `${raw.slice(0, 2400)}…` : raw;
  } catch {
    return String(value);
  }
}

function rowId(row: Row, index: number, keys: string[] = ['modelId', 'id', 'name', 'model', 'path', 'repo_id']): string {
  for (const key of keys) {
    const value = text(row[key]);
    if (value) return value;
  }
  return `#${index + 1}`;
}

function tagOf(value: unknown): string {
  const row = asRow(value);
  return text(row._tag || row.tag);
}

function residencyStateOf(row: Row): Row {
  return asRow(asRow(row.acquisitionState).residencyState);
}

function residencyTag(row: Row): string {
  return tagOf(residencyStateOf(row));
}

function acquisitionTag(row: Row): string {
  return tagOf(row.acquisitionState);
}

function isLoaded(row: Row): boolean {
  const residency = residencyTag(row).toLowerCase();
  const serving = tagOf(row.servingState).toLowerCase();
  return row.loaded === true
    || row.running === true
    || row.status === 'loaded'
    || row.state === 'loaded'
    || residency === 'ready'
    || residency === 'loaded'
    || serving === 'ready';
}

function modelStateText(row: Row): string {
  const residency = residencyStateOf(row);
  const residencyLabel = tagOf(residency);
  if (residencyLabel) {
    if (residencyLabel.toLowerCase() === 'loading') {
      const stage = text(residency.stage);
      const fraction = progressValue(row);
      const details = [stage, fraction !== null ? `${Math.round(fraction)} %` : ''].filter(Boolean).join(' ');
      return details ? `${residencyLabel} (${details})` : residencyLabel;
    }
    return residencyLabel;
  }
  const acquisition = acquisitionTag(row);
  if (acquisition) return acquisition;
  return text(row.status || row.state || row.phase || (isLoaded(row) ? 'loaded' : ''));
}

function progressValue(row: Row): number | null {
  const residency = residencyStateOf(row);
  const acquisition = asRow(row.acquisitionState);
  const fraction = row.fraction ?? residency.fraction ?? acquisition.fraction;
  if (typeof fraction === 'number' && Number.isFinite(fraction)) {
    return Math.max(0, Math.min(100, fraction <= 1 ? fraction * 100 : fraction));
  }
  const raw = row.progress ?? row.percent ?? row.percentage;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.min(100, raw <= 1 && row.progress !== undefined ? raw * 100 : raw));
  }
  if (typeof raw === 'string') {
    const match = raw.match(/\d+(?:[.,]\d+)?/);
    if (match) return Math.max(0, Math.min(100, Number(match[0].replace(',', '.'))));
  }
  return null;
}

function compactFacts(row: Row): string {
  const source = { ...asRow(row.detail), ...row };
  const keys: [string, string][] = [
    ['size', 'Taille'],
    ['size_gb', 'Taille (Go)'],
    ['size_bytes', 'Taille (octets)'],
    ['quantization', 'Quantification'],
    ['quant', 'Quantification'],
    ['speed', 'Vitesse'],
    ['speed_tokens_per_s', 'Vitesse (jetons/s)'],
    ['estimated_speed', 'Vitesse estimée'],
    ['tokens_per_second', 'Jetons/s'],
    ['placement', 'Placement'],
    ['location', 'Emplacement'],
    ['gpu_layers', 'Couches GPU'],
    ['vram_gb', 'VRAM (Go)'],
    ['ram_gb', 'RAM (Go)'],
  ];
  const parts: string[] = [];
  for (const [key, label] of keys) {
    const value = source[key];
    if (value === undefined || value === null || value === '') continue;
    const rendered = Array.isArray(value) ? value.map((item) => text(item)).join(', ') : text(value);
    if (rendered) parts.push(`${label} : ${rendered}`);
  }
  return parts.join(' · ');
}

const smallButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';
const inputClass =
  'w-full rounded-lg border border-line bg-panel-2 px-3 py-2 font-mono text-xs outline-none focus:border-neon/60';

function PreBlock({ value }: { value: unknown }) {
  const rendered = typeof value === 'string' ? value : pretty(value);
  if (!rendered) return null;
  return (
    <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-line bg-void/60 p-2.5 font-mono text-[11px] leading-relaxed text-ink-dim">
      {rendered}
    </pre>
  );
}

export default function MagnitudePanel({
  onSettingsUpdated,
  onParallelUpdated,
}: {
  onSettingsUpdated?: (settings: SettingsView) => void;
  onParallelUpdated?: (value: number) => void;
}) {
  const { push } = useToast();
  const [status, setStatus] = useState<MagnitudeStatus | null>(null);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [busy, setBusy] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);

  const [remoteUrl, setRemoteUrl] = useState('http://127.0.0.1:10100/inference/v1');
  const [remoteKey, setRemoteKey] = useState('');
  const [autoStart, setAutoStart] = useState(true);

  const [models, setModels] = useState<Row[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchRows, setSearchRows] = useState<Row[]>([]);
  const [selectedModel, setSelectedModel] = useState('');
  const [contextValue, setContextValue] = useState('auto');
  const [drafter, setDrafter] = useState('');
  const [modelDetail, setModelDetail] = useState<{ id: string; data: unknown } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const [parallel, setParallel] = useState<MagnitudeParallel | null>(null);
  const [recommendation, setRecommendation] = useState<MagnitudeRecommendation | null>(null);

  const [hardware, setHardware] = useState<unknown>(null);
  const [devices, setDevices] = useState<unknown>(null);
  const [memoryShow, setMemoryShow] = useState<unknown>(null);
  const [ramMax, setRamMax] = useState('');
  const [ramReserve, setRamReserve] = useState('');
  const [vramMax, setVramMax] = useState('');
  const [vramReserve, setVramReserve] = useState('');
  const [memoryDevice, setMemoryDevice] = useState('');
  const [deviceSelection, setDeviceSelection] = useState('auto');

  const [folders, setFolders] = useState<Row[]>([]);
  const [folderPath, setFolderPath] = useState('');
  const [hfInfo, setHfInfo] = useState<unknown>(null);
  const [updateInfo, setUpdateInfo] = useState<unknown>(null);
  const [diagnosticText, setDiagnosticText] = useState('');

  const applySettings = useCallback((next: SettingsView) => {
    setSettings(next);
    setRemoteUrl(next.magnitudeBaseUrl || 'http://127.0.0.1:10100/inference/v1');
    setAutoStart(next.magnitudeAutoStart !== false);
    onSettingsUpdated?.(next);
  }, [onSettingsUpdated]);

  const refreshModels = useCallback(async () => {
    try {
      const result = await api.magnitude.models();
      const rows = rowsFrom(result, ['models']);
      setModels(rows);
      setSelectedModel((current) => {
        const ids = rows.map((row, index) => rowId(row, index));
        return current && ids.includes(current) ? current : (ids[0] || '');
      });
    } catch {
      // Le moteur est peut-être absent : le statut affiche le diagnostic.
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next = await api.magnitude.status();
      setStatus(next);
      setLoadError(null);
      if (next.engineReady) await refreshModels();
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [refreshModels]);

  useEffect(() => {
    let alive = true;
    api.settings
      .get()
      .then((config) => {
        if (!alive) return;
        setSettings(config);
        setRemoteUrl(config.magnitudeBaseUrl || 'http://127.0.0.1:10100/inference/v1');
        setAutoStart(config.magnitudeAutoStart !== false);
      })
      .catch(() => {});
    const initialTimer = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 12000);
    return () => {
      alive = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [refresh]);

  const run = async (label: string, task: () => Promise<void>, success?: string) => {
    if (busy) return;
    setBusy(label);
    try {
      await task();
      if (success) push(success, 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const startEngine = () =>
    run('start', async () => {
      const result = await api.magnitude.start();
      setStatus(result);
      if (result.action?.error) push(result.action.error, 'error');
      else if (result.engineReady) push('Moteur Magnitude prêt.', 'success');
      await refreshModels();
    });

  const stopEngine = () =>
    run('stop', async () => {
      const result = await api.magnitude.stop();
      setStatus(result.status);
      push(
        result.action?.stopped
          ? 'Moteur Magnitude arrêté.'
          : result.action?.reason || 'Moteur Magnitude externe laissé actif.',
        result.action?.stopped ? 'success' : 'info',
      );
    });

  const saveRemote = () =>
    run('remote', async () => {
      const next = await api.magnitude.saveRemote({
        baseUrl: remoteUrl.trim(),
        ...(remoteKey.trim() ? { apiKey: remoteKey.trim() } : {}),
        autoStart,
        applyToPrimary: true,
      });
      applySettings(next);
      setRemoteKey('');
      window.dispatchEvent(new Event('nexus:refresh'));
      await refresh();
    }, 'Serveur Magnitude enregistré (clé réseau chiffrée).');

  const suggestParallel = () =>
    run('parallel', async () => {
      const result = await api.magnitude.parallel();
      setParallel(result);
    });

  const applyParallel = () =>
    run('apply-parallel', async () => {
      if (!parallel) return;
      const next = await api.settings.save({ maxParallel: parallel.recommended });
      applySettings(next);
      onParallelUpdated?.(parallel.recommended);
      window.dispatchEvent(new Event('nexus:refresh'));
    }, 'Parallélisme local appliqué.');

  const modelAction = (label: string, id: string, action: 'load' | 'stop' | 'remove' | 'cancel' | 'pull') =>
    run(label, async () => {
      if (action === 'load') await api.magnitude.modelLoad(id);
      else if (action === 'stop') await api.magnitude.modelStop(id);
      else if (action === 'remove') await api.magnitude.modelRemove(id);
      else if (action === 'cancel') await api.magnitude.modelCancel(id);
      else await api.magnitude.modelPull(id);
      await refresh();
    });

  const toggleModel = (id: string, active: boolean) =>
    run('toggle-model', async () => {
      await api.magnitude.modelToggle(id, active ? 'disable' : 'enable');
      await refresh();
    });

  const applyContext = () =>
    run('context', async () => {
      if (!selectedModel) throw new Error('Choisissez un modèle.');
      const context = contextValue.trim();
      if (!context) throw new Error('Indiquez auto, une taille comme 48k ou un nombre de jetons.');
      await api.magnitude.modelContext(selectedModel, context);
      push('Contexte du modèle réglé.', 'success');
    });

  const applyDrafter = () =>
    run('drafter', async () => {
      if (!selectedModel) throw new Error('Choisissez un modèle.');
      if (!drafter.trim()) throw new Error('Indiquez le drafter à utiliser.');
      await api.magnitude.modelDrafter(selectedModel, drafter.trim());
      push('Drafter du modèle réglé.', 'success');
    });

  const showModel = (id: string) =>
    run('show', async () => {
      const result = await api.magnitude.modelShow(id);
      setModelDetail({ id, data: result.data ?? result });
    });

  const searchModels = () =>
    run('search', async () => {
      if (!searchQuery.trim()) throw new Error('Saisissez une recherche Hugging Face.');
      const result = await api.magnitude.modelSearch(searchQuery.trim());
      const rows = rowsFrom(result, ['results', 'models']);
      setSearchRows(rows);
      if (rows.length === 0) push('Aucun modèle trouvé pour cette recherche.', 'info');
    });

  const recommend = () =>
    run('recommend', async () => {
      const result = await api.magnitude.recommend();
      setRecommendation(result);
      if (result.parallel) setParallel(result.parallel);
    });

  const loadHardware = () =>
    run('hardware', async () => {
      const [hw, dev, mem] = await Promise.all([
        api.magnitude.hardware(),
        api.magnitude.devices().catch((err) => ({ data: null, error: errorMessage(err) })),
        api.magnitude.memory().catch((err) => ({ data: null, error: errorMessage(err) })),
      ]);
      setHardware(hw.data ?? hw);
      setDevices(dev.data ?? dev);
      setMemoryShow(mem.data ?? mem);
    });

  const applyMemory = () =>
    run('memory-set', async () => {
      const payload: MagnitudeMemorySetPayload = {};
      if (ramMax.trim()) payload.ramMax = ramMax.trim();
      if (ramReserve.trim()) payload.ramReserve = ramReserve.trim();
      if (vramMax.trim()) payload.vramMax = vramMax.trim();
      if (vramReserve.trim()) payload.vramReserve = vramReserve.trim();
      if (memoryDevice.trim()) payload.device = memoryDevice.trim();
      if (!payload.ramMax && !payload.ramReserve && !payload.vramMax && !payload.vramReserve) {
        throw new Error('Renseignez au moins une limite mémoire (ex. 44G ou auto).');
      }
      await api.magnitude.memorySet(payload);
      const shown = await api.magnitude.memory();
      setMemoryShow(shown.data ?? shown);
    }, 'Limites mémoire appliquées.');

  const resetMemory = () =>
    run('memory-reset', async () => {
      await api.magnitude.memoryReset();
      const shown = await api.magnitude.memory();
      setMemoryShow(shown.data ?? shown);
    }, 'Limites mémoire réinitialisées.');

  const applyDevice = () =>
    run('device-set', async () => {
      const selection = deviceSelection.trim();
      if (!selection) throw new Error('Indiquez auto ou un ou plusieurs numéros de périphériques (ex. 1 2).');
      await api.magnitude.deviceSet(selection);
      const shown = await api.magnitude.devices();
      setDevices(shown.data ?? shown);
    }, 'Sélection GPU appliquée.');

  const loadFolders = () =>
    run('folders', async () => {
      const result = await api.magnitude.folders();
      setFolders(rowsFrom(result, ['folders']));
    });

  const addFolder = () =>
    run('folder-add', async () => {
      if (!folderPath.trim()) throw new Error('Indiquez un dossier GGUF.');
      await api.magnitude.folderAdd(folderPath.trim());
      setFolderPath('');
      const result = await api.magnitude.folders();
      setFolders(rowsFrom(result, ['folders']));
      await refreshModels();
    }, 'Dossier GGUF ajouté.');

  const toggleFolder = (target: string, active: boolean) =>
    run('folder-toggle', async () => {
      await api.magnitude.folderToggle(target, active ? 'disable' : 'enable');
      const result = await api.magnitude.folders();
      setFolders(rowsFrom(result, ['folders']));
    });

  const checkHf = () =>
    run('hf', async () => {
      const result = await api.magnitude.hfStatus();
      setHfInfo(result.data ?? result);
    });

  const updateAction = (label: string, fn: () => Promise<void>, success?: string) =>
    run(label, async () => {
      await fn();
      if (success) push(success, 'success');
    });

  const copyDiagnostic = () =>
    run('copy-diag', async () => {
      await api.magnitude.copyDiagnostic();
      push('Diagnostic Magnitude copié dans le presse-papiers.', 'success');
    });

  const showDiagnostic = () =>
    run('diag', async () => {
      const report = await api.magnitude.diagnostic();
      setDiagnosticText(report.text);
    });

  const clearRemoteKey = () =>
    run('clear-key', async () => {
      const next = await api.magnitude.saveRemote({
        baseUrl: remoteUrl.trim(),
        clearKey: true,
        autoStart,
        applyToPrimary: true,
      });
      applySettings(next);
      window.dispatchEvent(new Event('nexus:refresh'));
      await refresh();
    }, 'Clé réseau Magnitude effacée.');

  const loaded = models.some(isLoaded);
  const downloads = models.filter((row) => {
    const acquisition = acquisitionTag(row).toLowerCase();
    const residency = residencyTag(row).toLowerCase();
    const state = text(row.state || row.status || row.phase).toLowerCase();
    const progress = progressValue(row);
    return row.downloading === true
      || ['downloading', 'pulling', 'queued', 'loading', 'preparing', 'optimizing'].includes(acquisition)
      || residency === 'loading'
      || ['downloading', 'pulling', 'queued'].includes(state)
      || (progress !== null && progress !== 100);
  });
  const loadedList = models.filter(isLoaded);
  const pinned = status?.pinnedVersion || settings?.magnitudePinnedVersion || '';
  const badgeReady = Boolean(status?.engineReady);

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Cpu className="h-4 w-4 text-neon" aria-hidden="true" /> Moteur local Magnitude
        </h2>
        <span
          role="status"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
            badgeReady
              ? 'border-neon-lime/30 bg-neon-lime/10 text-neon-lime'
              : 'border-amber-400/30 bg-amber-400/10 text-amber-300'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${badgeReady ? 'bg-neon-lime' : 'bg-amber-400'}`} aria-hidden="true" />
          {badgeReady ? 'Moteur Magnitude prêt' : 'Moteur Magnitude absent'}
        </span>
      </div>
      <p className="mb-3 text-sm text-ink-dim">
        Modèles locaux sans clé cloud, juge compris. NEXUS-01 ne démarre et n’arrête que le moteur
        qu’il a lui-même lancé ; un serveur distant ou externe reste intact.
      </p>

      {loadError && (
        <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {loadError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void refresh()} disabled={Boolean(busy)} className={smallButton}>
          {busy === 'refresh' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          Actualiser
        </button>
        <button type="button" onClick={() => void startEngine()} disabled={Boolean(busy)} className={smallButton}>
          <Play className="h-3.5 w-3.5" aria-hidden="true" /> Démarrer le moteur
        </button>
        <button
          type="button"
          onClick={() => void stopEngine()}
          disabled={Boolean(busy) || !status?.owned}
          title={status?.owned ? 'Arrêter le processus lancé par NEXUS-01' : 'Aucun processus lancé par NEXUS-01'}
          className={smallButton}
        >
          <Square className="h-3.5 w-3.5" aria-hidden="true" /> Arrêter (NEXUS-01)
        </button>
        <button
          type="button"
          onClick={() => updateAction('app-open', async () => { await api.magnitude.openApp(); })}
          disabled={Boolean(busy) || !status?.installed}
          className={smallButton}
        >
          <Activity className="h-3.5 w-3.5" aria-hidden="true" /> Ouvrir l’app Magnitude
        </button>
      </div>

      {status && (
        <dl className="mt-3 grid gap-2 rounded-xl border border-line bg-panel-2 p-3 font-mono text-[11px] text-ink-dim sm:grid-cols-2">
          <div><dt className="text-[10px] uppercase tracking-wider">CLI</dt><dd className="text-ink">{status.installed ? 'installée' : 'absente'}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Adresse</dt><dd className="break-all text-ink">{status.baseUrl}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Santé</dt><dd className={status.engineReady ? 'text-neon-lime' : 'text-amber-300'}>{status.engineReady ? 'prête' : status.healthError || 'injoignable'}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Processus NEXUS-01</dt><dd className="text-ink">{status.owned ? `oui (pid ${status.pid})` : 'non (externe ou absent)'}</dd></div>
        </dl>
      )}
      {status?.plainHttpRemote && (
        <p role="alert" className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Connexion HTTP simple vers un serveur distant : la clé réseau circule sans chiffrement de transport. Utilisez HTTPS ou Tailscale.
        </p>
      )}
      {status && !status.installed && (
        <p className="mt-2 rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs text-ink-dim">
          CLI Magnitude introuvable. Vous pouvez utiliser un serveur distant ci-dessous, ou installer
          Magnitude puis définir <code className="font-mono">NEXUS_MAGNITUDE_BIN</code> si nécessaire.
        </p>
      )}

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <UploadCloud className="h-4 w-4 text-neon" aria-hidden="true" /> Serveur Magnitude distant
        </h3>
        <p className="mb-2 text-xs text-ink-dim">
          Pour un PC GPU sur le réseau local ou Tailscale. La clé réseau est chiffrée par Windows et
          n’est jamais stockée en clair ni exportée.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <label htmlFor="magnitude-url" className="mb-1 block text-[11px] font-semibold text-ink-dim">URL du serveur</label>
            <input
              id="magnitude-url"
              value={remoteUrl}
              onChange={(event) => setRemoteUrl(event.target.value)}
              placeholder="http://192.168.1.20:10100/inference/v1"
              spellCheck={false}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="magnitude-network-key" className="mb-1 block text-[11px] font-semibold text-ink-dim">
              Clé réseau {settings?.hasMagnitudeKey && <span className="font-mono text-neon">{settings.magnitudeKeyHint}</span>}
            </label>
            <input
              id="magnitude-network-key"
              type="password"
              value={remoteKey}
              onChange={(event) => setRemoteKey(event.target.value)}
              placeholder={settings?.hasMagnitudeKey ? 'Laisser vide pour garder la clé chiffrée' : 'Clé réseau Magnitude (facultative)'}
              autoComplete="off"
              spellCheck={false}
              className={inputClass}
            />
          </div>
        </div>
        <label className="mt-2 flex items-center gap-2 text-xs text-ink-dim">
          <input type="checkbox" checked={autoStart} onChange={(event) => setAutoStart(event.target.checked)} className="h-3.5 w-3.5 accent-cyan-400" />
          Démarrer Magnitude avec NEXUS-01 quand un fournisseur Magnitude est configuré
        </label>
        {remoteUrl.trim().toLowerCase().startsWith('http://') && !/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::|\/|$)/i.test(remoteUrl.trim()) && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-200">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            HTTP simple distant : la clé réseau n’est pas chiffrée sur le réseau. Préférez HTTPS ou Tailscale.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void saveRemote()} disabled={Boolean(busy)} className={smallButton}>
            Enregistrer et utiliser comme fournisseur principal
          </button>
          {settings?.hasMagnitudeKey && (
            <button type="button" onClick={() => void clearRemoteKey()} disabled={Boolean(busy)} className={`${smallButton} border-rose-500/30 text-rose-200`}>
              Effacer la clé réseau
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <HardDriveDownload className="h-4 w-4 text-neon" aria-hidden="true" /> Modèles installés et chargés
        </h3>
        {!badgeReady && <p className="mb-2 text-xs text-ink-dim">Démarrez le moteur Magnitude pour lister les modèles.</p>}
        {badgeReady && models.length > 0 && !loaded && (
          <p role="status" className="mb-2 flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Premier appel long : aucun modèle n’est chargé. Utilisez « Charger le modèle » pour éviter les délais et les fausses mesures de latence.
          </p>
        )}
        {loadedList.length > 0 && (
          <p className="mb-2 text-xs text-neon-lime">
            Chargé(s) : {loadedList.map((row, index) => rowId(row, index)).join(', ')}
          </p>
        )}
        {models.length > 0 ? (
          <ul className="space-y-2">
            {models.map((row, index) => {
              const id = rowId(row, index);
              const stateText = modelStateText(row);
              const facts = compactFacts(row);
              const active = row.enabled !== false && stateText !== 'disabled';
              return (
                <li key={`${id}-${index}`} className="rounded-xl border border-line bg-panel-2 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-all font-mono text-xs text-ink">{id}</p>
                      <p className="mt-1 text-[11px] text-ink-dim">
                        {stateText && <span className="font-semibold text-neon">{stateText}</span>}
                        {stateText && facts ? ' · ' : ''}
                        {facts || (row.size ? `Taille : ${text(row.size)}` : '')}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => void modelAction('load', id, 'load')} disabled={Boolean(busy)} className={smallButton}>
                        Charger le modèle
                      </button>
                      <button type="button" onClick={() => void modelAction('stop', id, 'stop')} disabled={Boolean(busy)} className={smallButton}>
                        Décharger
                      </button>
                      <button type="button" onClick={() => void showModel(id)} disabled={Boolean(busy)} className={smallButton}>
                        Détails
                      </button>
                      <button type="button" onClick={() => void toggleModel(id, active)} disabled={Boolean(busy)} className={smallButton}>
                        {active ? 'Désactiver' : 'Activer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemove(id)}
                        disabled={Boolean(busy)}
                        className={`${smallButton} border-rose-500/30 text-rose-200 hover:bg-rose-500/10`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-line px-3 py-3 text-xs text-ink-dim">
            {badgeReady ? 'Aucun modèle installé. Recherchez-en un ci-dessous.' : 'Aucun modèle détecté.'}
          </p>
        )}

        {modelDetail && (
          <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3">
            <p className="font-mono text-xs text-ink">Détails : {modelDetail.id}</p>
            <PreBlock value={modelDetail.data} />
          </div>
        )}

        {models.length > 0 && (
          <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3">
            <p className="mb-2 text-xs font-semibold text-ink">Contexte et drafter du modèle</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="magnitude-model-select" className="mb-1 block text-[11px] text-ink-dim">Modèle</label>
                <select id="magnitude-model-select" value={selectedModel} onChange={(event) => setSelectedModel(event.target.value)} className={inputClass}>
                  {models.map((row, index) => {
                    const id = rowId(row, index);
                    return <option key={`${id}-${index}`} value={id}>{id}</option>;
                  })}
                </select>
              </div>
              <div>
                <label htmlFor="magnitude-context" className="mb-1 block text-[11px] text-ink-dim">Contexte (auto, 48k, 1m ou jetons)</label>
                <div className="flex gap-1.5">
                  <input id="magnitude-context" value={contextValue} onChange={(event) => setContextValue(event.target.value)} placeholder="auto ou 48k" className={inputClass} />
                  <button type="button" onClick={() => void applyContext()} disabled={Boolean(busy)} className={smallButton}>Régler</button>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="magnitude-drafter" className="mb-1 block text-[11px] text-ink-dim">Drafter (auto, none, built-in ou référence)</label>
                <div className="flex gap-1.5">
                  <input id="magnitude-drafter" value={drafter} onChange={(event) => setDrafter(event.target.value)} placeholder="auto, none, built-in ou modèle" className={inputClass} />
                  <button type="button" onClick={() => void applyDrafter()} disabled={Boolean(busy)} className={smallButton}>Appliquer</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <Search className="h-4 w-4 text-neon" aria-hidden="true" /> Rechercher et télécharger un modèle Hugging Face
        </h3>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void searchModels(); } }}
            placeholder="ex. Qwen2.5 7B instruct GGUF"
            aria-label="Rechercher un modèle Hugging Face"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <button type="button" onClick={() => void searchModels()} disabled={Boolean(busy) || !searchQuery.trim()} className={smallButton}>
            {busy === 'search' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Search className="h-3.5 w-3.5" aria-hidden="true" />}
            Rechercher
          </button>
        </div>
        {searchRows.length > 0 && (
          <ul className="mt-2 space-y-2">
            {searchRows.map((row, index) => {
              const id = rowId(row, index);
              const facts = compactFacts(row);
              return (
                <li key={`${id}-${index}`} className="rounded-xl border border-line bg-panel-2 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-all font-mono text-xs text-ink">{id}</p>
                      {row.description ? <p className="mt-1 line-clamp-2 text-[11px] text-ink-dim">{text(row.description)}</p> : null}
                      {facts && <p className="mt-1 text-[11px] text-ink-dim">{facts}</p>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => void modelAction('pull', id, 'pull')} disabled={Boolean(busy)} className={smallButton}>
                        <Download className="h-3.5 w-3.5" aria-hidden="true" /> Télécharger
                      </button>
                      <button type="button" onClick={() => void modelAction('cancel', id, 'cancel')} disabled={Boolean(busy)} className={smallButton}>
                        Annuler
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {downloads.length > 0 && (
        <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3">
          <p className="mb-2 text-xs font-semibold text-ink">Téléchargements en cours</p>
          <ul className="space-y-2">
            {downloads.map((row, index) => {
              const id = rowId(row, index);
              const percent = progressValue(row);
              return (
                <li key={`${id}-dl-${index}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="break-all font-mono text-[11px] text-ink">{id}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-ink-dim">{percent !== null ? `${Math.round(percent)} %` : modelStateText(row) || 'en cours'}</span>
                      <button type="button" onClick={() => void modelAction('cancel', id, 'cancel')} disabled={Boolean(busy)} className={smallButton}>Annuler</button>
                    </div>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-void" aria-hidden="true">
                    <div className="h-full rounded-full bg-neon transition-all" style={{ width: `${percent ?? 15}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <MemoryStick className="h-4 w-4 text-neon" aria-hidden="true" /> Recommandations, mémoire et GPU
        </h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void recommend()} disabled={Boolean(busy) || !status?.installed} className={smallButton}>
            {busy === 'recommend' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <MemoryStick className="h-3.5 w-3.5" aria-hidden="true" />}
            Recommander des modèles
          </button>
          <button type="button" onClick={() => void suggestParallel()} disabled={Boolean(busy)} className={smallButton}>
            Conseiller maxParallel
          </button>
          <button type="button" onClick={() => void loadHardware()} disabled={Boolean(busy) || !status?.installed} className={smallButton}>
            {busy === 'hardware' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Cpu className="h-3.5 w-3.5" aria-hidden="true" />}
            Diagnostic matériel
          </button>
        </div>

        {parallel && (
          <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-ink">
                maxParallel conseillé : <span className="font-mono font-semibold text-neon">{parallel.recommended}</span>
                {parallel.vramGB !== null && <span className="text-ink-dim"> · VRAM {parallel.vramGB} Go</span>}
                {parallel.ramGB !== null && <span className="text-ink-dim"> · RAM {parallel.ramGB} Go</span>}
              </p>
              <button type="button" onClick={() => void applyParallel()} disabled={Boolean(busy)} className={smallButton}>
                Appliquer
              </button>
            </div>
            <p className="mt-1 text-ink-dim">{parallel.reason}</p>
            {parallel.warning && (
              <p className="mt-1 flex items-start gap-1.5 text-amber-200">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {parallel.warning}
              </p>
            )}
          </div>
        )}

        {recommendation && (
          <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3 text-xs">
            <p className="mb-2 font-semibold text-ink">Modèles recommandés pour ce PC</p>
            {recommendation.models.length > 0 ? (
              <ul className="space-y-2">
                {recommendation.models.map((item, index) => {
                  const row = asRow(item);
                  const id = rowId(row, index, ['modelId', 'id', 'model', 'name']);
                  const facts = compactFacts(row);
                  return (
                    <li key={`${id}-rec-${index}`} className="rounded-lg border border-line bg-panel p-2.5">
                      <p className="break-all font-mono text-[11px] text-neon">{id}</p>
                      {facts && <p className="mt-1 text-[11px] text-ink-dim">{facts}</p>}
                      <PreBlock value={row.detail ?? row} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <PreBlock value={recommendation.raw} />
            )}
            {recommendation.warning && (
              <p className="mt-2 flex items-start gap-1.5 text-amber-200">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {recommendation.warning}
              </p>
            )}
          </div>
        )}

        <details className="mt-3 rounded-xl border border-line bg-panel-2 p-3">
          <summary className="cursor-pointer text-xs font-semibold text-ink">Contrôle avancé mémoire, GPU et diagnostics</summary>
          <div className="mt-3 space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label htmlFor="magnitude-ram-max" className="mb-1 block text-[11px] text-ink-dim">RAM max (--ram-max)</label>
                <input id="magnitude-ram-max" value={ramMax} onChange={(event) => setRamMax(event.target.value)} placeholder="ex. 44G ou auto" className={inputClass} />
              </div>
              <div>
                <label htmlFor="magnitude-ram-reserve" className="mb-1 block text-[11px] text-ink-dim">Réserve RAM (--ram-reserve)</label>
                <input id="magnitude-ram-reserve" value={ramReserve} onChange={(event) => setRamReserve(event.target.value)} placeholder="ex. 8G ou auto" className={inputClass} />
              </div>
              <div>
                <label htmlFor="magnitude-vram-max" className="mb-1 block text-[11px] text-ink-dim">VRAM max (--vram-max)</label>
                <input id="magnitude-vram-max" value={vramMax} onChange={(event) => setVramMax(event.target.value)} placeholder="ex. 16GiB ou auto" className={inputClass} />
              </div>
              <div>
                <label htmlFor="magnitude-vram-reserve" className="mb-1 block text-[11px] text-ink-dim">Réserve VRAM (--vram-reserve)</label>
                <input id="magnitude-vram-reserve" value={vramReserve} onChange={(event) => setVramReserve(event.target.value)} placeholder="ex. 2G ou auto" className={inputClass} />
              </div>
              <div>
                <label htmlFor="magnitude-memory-device" className="mb-1 block text-[11px] text-ink-dim">GPU ciblé pour VRAM (--device)</label>
                <input id="magnitude-memory-device" value={memoryDevice} onChange={(event) => setMemoryDevice(event.target.value)} placeholder="n° GPU (ex. 1), facultatif" className={inputClass} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void applyMemory()} disabled={Boolean(busy)} className={smallButton}>Appliquer mémoire</button>
              <button type="button" onClick={() => void resetMemory()} disabled={Boolean(busy)} className={smallButton}>Réinitialiser mémoire</button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="magnitude-device-selection" className="mb-1 block text-[11px] text-ink-dim">Périphériques actifs (devices set)</label>
                <input id="magnitude-device-selection" value={deviceSelection} onChange={(event) => setDeviceSelection(event.target.value)} placeholder="auto ou numéros, ex. 1 2" className={inputClass} />
              </div>
              <div className="flex items-end">
                <button type="button" onClick={() => void applyDevice()} disabled={Boolean(busy)} className={smallButton}>Appliquer la sélection GPU</button>
              </div>
            </div>
            <div className="grid gap-2 lg:grid-cols-3">
              <div>
                <p className="mb-1 text-[11px] font-semibold text-ink">Matériel</p>
                <PreBlock value={hardware} />
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold text-ink">Périphériques</p>
                <PreBlock value={devices} />
              </div>
              <div>
                <p className="mb-1 text-[11px] font-semibold text-ink">Mémoire (memory show)</p>
                <PreBlock value={memoryShow} />
              </div>
            </div>
          </div>
        </details>
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <FolderPlus className="h-4 w-4 text-neon" aria-hidden="true" /> Dossiers GGUF existants
        </h3>
        <p className="mb-2 text-xs text-ink-dim">
          Réutilisez les modèles déjà installés par Ollama, LM Studio, llama.cpp ou Hugging Face.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={folderPath}
            onChange={(event) => setFolderPath(event.target.value)}
            placeholder="C:\\Users\\vous\\.cache\\huggingface\\hub"
            aria-label="Dossier GGUF à ajouter"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <button type="button" onClick={() => void addFolder()} disabled={Boolean(busy) || !folderPath.trim()} className={smallButton}>Ajouter</button>
          <button type="button" onClick={() => void loadFolders()} disabled={Boolean(busy)} className={smallButton}>Lister</button>
        </div>
        {folders.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {folders.map((row, index) => {
              const target = rowId(row, index, ['path', 'id', 'name']);
              const active = row.enabled !== false;
              return (
                <li key={`${target}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel-2 px-3 py-2">
                  <span className="break-all font-mono text-[11px] text-ink">{target}{row.models !== undefined ? ` · ${Array.isArray(row.models) ? row.models.length : text(row.models)} modèle(s)` : ''}</span>
                  <button type="button" onClick={() => void toggleFolder(target, active)} disabled={Boolean(busy)} className={smallButton}>
                    {active ? 'Désactiver' : 'Activer'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="mt-4 grid gap-4 border-t border-line pt-4 lg:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-semibold">Compte Hugging Face</h3>
          <button type="button" onClick={() => void checkHf()} disabled={Boolean(busy)} className={smallButton}>
            Vérifier le compte HF
          </button>
          <PreBlock value={hfInfo} />
          <p className="mt-2 text-[11px] text-ink-dim">
            Pour un modèle protégé, connectez-vous dans le terminal :{' '}
            <code className="font-mono text-ink">magnitude hf login</code>. Pour vous déconnecter :{' '}
            <code className="font-mono text-ink">magnitude hf logout</code>. NEXUS-01 ne stocke jamais le jeton Hugging Face.
          </p>
        </div>

        <div>
          <h3 className="mb-1 text-sm font-semibold">Mises à jour Magnitude</h3>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => updateAction('update-check', async () => { const r = await api.magnitude.updateCheck(); setUpdateInfo(r.data ?? r); })}
              disabled={Boolean(busy) || !status?.installed}
              className={smallButton}
            >
              Vérifier
            </button>
            <button
              type="button"
              onClick={() => updateAction('update-status', async () => { const r = await api.magnitude.updateStatus(); setUpdateInfo(r.data ?? r); })}
              disabled={Boolean(busy) || !status?.installed}
              className={smallButton}
            >
              Statut
            </button>
            <button
              type="button"
              onClick={() => updateAction('update-install', async () => {
                const r = await api.magnitude.updateInstall();
                setUpdateInfo(r.data ?? r);
                await refresh();
              }, 'Mise à jour Magnitude installée.')}
              disabled={Boolean(busy) || !status?.installed}
              className={smallButton}
            >
              Installer la mise à jour
            </button>
            {pinned ? (
              <button
                type="button"
                onClick={() => updateAction('update-unpin', async () => {
                  const r = await api.magnitude.updateUnpin();
                  setUpdateInfo({ unpinned: true, ...r });
                  setSettings((current) => (current ? { ...current, magnitudePinnedVersion: '' } : current));
                  await refresh();
                }, 'Version Magnitude désépinglée.')}
                disabled={Boolean(busy)}
                className={smallButton}
              >
                Désépingler {pinned}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => updateAction('update-pin', async () => {
                  const r = await api.magnitude.updatePin();
                  setUpdateInfo({ pinned: true, ...r });
                  setSettings((current) => (current ? { ...current, magnitudePinnedVersion: r.pinnedVersion || current.magnitudePinnedVersion } : current));
                  await refresh();
                }, 'Version Magnitude épinglée.')}
                disabled={Boolean(busy) || !status?.installed}
                className={smallButton}
              >
                Épingler la version
              </button>
            )}
          </div>
          <PreBlock value={updateInfo} />
        </div>
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="mb-1 text-sm font-semibold">Journal et diagnostic du moteur</h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void copyDiagnostic()} disabled={Boolean(busy)} className={smallButton}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copier le diagnostic
          </button>
          <button type="button" onClick={() => void showDiagnostic()} disabled={Boolean(busy)} className={smallButton}>
            Afficher le diagnostic
          </button>
        </div>
        {diagnosticText && <PreBlock value={diagnosticText} />}
        <div className="mt-2 rounded-lg border border-line bg-void/60 p-2.5">
          {status?.logs && status.logs.length > 0 ? (
            <pre className="max-h-40 overflow-auto font-mono text-[10px] leading-relaxed text-ink-dim">
              {status.logs.slice(-14).map((row) => `${row.at.slice(11, 19)} ${row.line}`).join('\n')}
            </pre>
          ) : (
            <p className="text-[11px] text-ink-dim">Aucune sortie du moteur capturée pour le moment.</p>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        title="Supprimer ce modèle Magnitude ?"
        message={`Le modèle ${confirmRemove || ''} et ses fichiers téléchargés seront supprimés du disque. Cette action est irréversible.`}
        confirmLabel="Supprimer"
        busy={busy === 'remove'}
        onConfirm={() => {
          const id = confirmRemove;
          setConfirmRemove(null);
          if (id) void modelAction('remove', id, 'remove');
        }}
        onCancel={() => setConfirmRemove(null)}
      />
    </section>
  );
}
