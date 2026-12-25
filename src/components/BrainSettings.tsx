import { useEffect, useState } from 'react';
import { Download, FolderOpen, FolderPlus, LoaderCircle, Network } from 'lucide-react';
import { useToast } from './toast-context';
import {
  BRAIN_DEFAULT_MB,
  BRAIN_MAX_MB,
  BRAIN_MIN_MB,
  BRAIN_PRESETS,
  brainSizeParts,
  formatBrainSize,
  formatBytes,
  parseBrainSize,
} from '../lib/constants';
import type { BrainUnit } from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import type { MemoryStatus } from '../lib/types';
import TelegramBrainSettings from './TelegramBrainSettings';

export default function BrainSettings({
  onEnabledChange,
  onLimitSaved,
}: {
  onEnabledChange?: (enabled: boolean) => void;
  onLimitSaved?: (limitMb: number) => void;
} = {}) {
  const { push } = useToast();
  const [memory, setMemory] = useState<MemoryStatus | null>(null);
  const [memoryBusy, setMemoryBusy] = useState(false);
  const [brainSizeValue, setBrainSizeValue] = useState(String(BRAIN_DEFAULT_MB));
  const [brainSizeUnit, setBrainSizeUnit] = useState<BrainUnit>('Mo');
  const brainLimitMbInput = parseBrainSize(brainSizeValue, brainSizeUnit);

  useEffect(() => {
    onEnabledChange?.(Boolean(memory?.enabled));
  }, [memory?.enabled, onEnabledChange]);

  const applyMemoryState = (next: MemoryStatus) => {
    const parts = brainSizeParts(next.limitMb);
    setMemory(next);
    setBrainSizeValue(parts.value);
    setBrainSizeUnit(parts.unit);
  };

  const refreshMemory = async () => {
    try {
      applyMemoryState(await api.memory.status());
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
      applyMemoryState(next);
      onLimitSaved?.(next.limitMb);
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

  return (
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
              className="w-32 rounded-xl border border-line bg-panel-2 px-3 py-2.5 font-mono text-sm focus:border-neon/60"
            />
          </div>
          <select
            aria-label="Unité de taille du cerveau"
            value={brainSizeUnit}
            onChange={(event) => setBrainSizeUnit(event.target.value as BrainUnit)}
            className="rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60"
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
      <TelegramBrainSettings brainEnabled={Boolean(memory?.enabled)} />
    </section>
  );
}
