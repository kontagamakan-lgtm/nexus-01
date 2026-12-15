import { useEffect, useState } from 'react';
import { CircleAlert, TriangleAlert, X } from 'lucide-react';
import { api } from '../lib/ipc';
import type { MemoryWriteError, StorageStatus } from '../lib/types';

export default function StorageAlert() {
  const [storage, setStorage] = useState<StorageStatus | null>(null);
  const [memoryError, setMemoryError] = useState<MemoryWriteError | null>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    let alive = true;
    api.storage
      .status()
      .then((next) => {
        if (alive) setStorage(next);
      })
      .catch(() => {
        /* l'alerte sera mise à jour par les événements */
      });
    const stopStorage = api.storage.onStatus((next) => setStorage(next));
    const stopMemory = api.memory.onWriteError((error) => setMemoryError(error));
    const onBrainUpdated = () => {
      setMemoryError((current) => (current?.scope === 'brain-full' ? null : current));
    };
    window.addEventListener('nexus:brain-updated', onBrainUpdated);
    return () => {
      alive = false;
      stopStorage();
      stopMemory();
      window.removeEventListener('nexus:brain-updated', onBrainUpdated);
    };
  }, []);

  const retry = async () => {
    setRetrying(true);
    try {
      await api.storage.retry();
    } catch {
      /* l'alerte reste visible */
    } finally {
      setRetrying(false);
    }
  };

  const writeError = storage?.writeError;
  const encryptionError = /chiffrement/i.test(writeError?.message || '');
  const brainFull = memoryError?.scope === 'brain-full';
  if (!writeError && !memoryError) return null;

  const openBrainSettings = () => {
    setMemoryError(null);
    try {
      window.sessionStorage.setItem('nexus:focus-brain', '1');
    } catch {
      /* stockage de session indisponible */
    }
    window.location.hash = '#/parametres';
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-3 z-[75] mx-auto flex w-[min(48rem,calc(100vw-2rem))] flex-col gap-2"
      aria-live="assertive"
    >
      {writeError && (
        <div
          role="alert"
          className="pointer-events-auto flex flex-wrap items-start gap-3 rounded-xl border border-rose-500/60 bg-rose-950/95 px-4 py-3 text-sm text-rose-50 shadow-xl shadow-black/50"
        >
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Données non enregistrées</p>
            <p className="mt-0.5 text-xs leading-relaxed text-rose-100">
              {encryptionError
                ? "Le chiffrement Windows est indisponible ou a échoué. Les modifications restent en mémoire et ne sont pas écrites en clair. Elles seront perdues si vous fermez l'application."
                : 'L’écriture du fichier de données a échoué. Les dernières modifications risquent d’être perdues si vous fermez l’application.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void retry()}
            disabled={retrying}
            className="rounded-lg border border-rose-300/50 px-3 py-1.5 text-xs font-semibold text-rose-50 transition hover:bg-rose-500/20 disabled:opacity-50"
          >
            {retrying ? 'Nouvelle tentative…' : 'Réessayer'}
          </button>
        </div>
      )}
      {memoryError && (
        <div
          role="alert"
          className="pointer-events-auto flex flex-wrap items-start gap-3 rounded-xl border border-amber-400/50 bg-amber-950/95 px-4 py-3 text-sm text-amber-50 shadow-xl shadow-black/40"
        >
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {brainFull ? 'Cerveau plein' : 'Note Obsidian non enregistrée'}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-100">
              {brainFull
                ? `${memoryError.message} Agrandissez l’espace alloué dans les paramètres pour enregistrer les prochaines notes.`
                : `${memoryError.message} Vérifiez le dossier du vault dans Paramètres.`}
            </p>
          </div>
          {brainFull && (
            <button
              type="button"
              onClick={openBrainSettings}
              className="rounded-lg border border-amber-300/50 px-3 py-1.5 text-xs font-semibold text-amber-50 transition hover:bg-amber-500/20"
            >
              Agrandir l’espace
            </button>
          )}
          <button
            type="button"
            onClick={() => setMemoryError(null)}
            className="rounded p-1 text-amber-200 transition hover:text-amber-50"
            aria-label="Fermer l’alerte de mémoire"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
