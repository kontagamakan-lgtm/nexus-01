import { useEffect, useState } from 'react';
import { ArchiveRestore, LoaderCircle, TriangleAlert } from 'lucide-react';
import { ConfirmDialog } from './Modal';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import type { BackupFile } from '../lib/types';

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

/** Copies locales gardees au demarrage. Elles reviennent sans passer par l'explorateur. */
export default function LocalBackups() {
  const { push } = useToast();
  const [backups, setBackups] = useState<BackupFile[]>([]);
  const [target, setTarget] = useState<BackupFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.app
      .listBackups()
      .then((rows) => {
        if (alive) setBackups(rows);
      })
      .catch(() => {
        /* la liste reste vide : le reste de la page fonctionne */
      });
    return () => {
      alive = false;
    };
  }, []);

  const restore = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.app.restoreBackup(target.file);
      push(
        `Sauvegarde restaurée : ${result.models} modèle(s), ${result.tasks} tâche(s).`,
        'success',
      );
      window.location.hash = '#/console';
      window.location.reload();
    } catch (err) {
      setBusy(false);
      setTarget(null);
      setError(errorMessage(err));
    }
  };

  if (backups.length === 0) return null;

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <ArchiveRestore className="h-4 w-4 text-neon" aria-hidden="true" /> Sauvegardes locales
      </h2>
      <p className="mb-3 text-sm text-ink-dim">
        Copies du fichier de données gardées sur ce disque, la plus récente d'abord. Une copie
        chiffrée ne s'ouvre qu'avec le compte Windows qui l'a créée.
      </p>
      <ul className="space-y-2">
        {backups.map((backup) => (
          <li
            key={backup.file}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel-2 px-3 py-2"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold">{formatDate(backup.createdAt)}</p>
              <p className="break-all font-mono text-[11px] text-ink-dim">
                {backup.name} · {formatSize(backup.size)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setTarget(backup);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:border-neon/50 hover:bg-panel"
            >
              <ArchiveRestore className="h-4 w-4" aria-hidden="true" /> Restaurer la copie
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
      <ConfirmDialog
        open={Boolean(target)}
        title="Restaurer cette copie ?"
        message="Les données actuelles seront remplacées par cette copie. La clé API revient si ce compte Windows peut déchiffrer le fichier."
        confirmLabel="Restaurer"
        busy={busy}
        onConfirm={() => void restore()}
        onCancel={() => {
          if (!busy) setTarget(null);
        }}
      />
      {busy && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm text-ink-dim">
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> Restauration en
          cours…
        </p>
      )}
    </section>
  );
}
