import { useEffect, useState } from 'react';
import { Archive, CheckCircle2, LoaderCircle, ShieldCheck, TriangleAlert, Upload } from 'lucide-react';
import { ConfirmDialog } from './Modal';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import { formatBytes, formatDate } from '../lib/constants';
import type { AutoBackupStatus, FullBackup, SettingsView } from '../lib/types';

export default function FullBackups() {
  const { push } = useToast();
  const [backups, setBackups] = useState<FullBackup[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [drills, setDrills] = useState<Record<string, { ok: boolean; checked: number; problems: string[] }>>({});
  const [restoreTarget, setRestoreTarget] = useState<FullBackup | null>(null);
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [autoStatus, setAutoStatus] = useState<AutoBackupStatus | null>(null);
  const [autoInterval, setAutoInterval] = useState('24');

  const refresh = async () => {
    try {
      const [list, status, config] = await Promise.all([
        api.backups.list(),
        api.backups.status().catch(() => null),
        api.settings.get().catch(() => null),
      ]);
      setBackups(list);
      if (status) setAutoStatus(status);
      if (config) {
        setSettings(config);
        setAutoInterval(String(config.autoBackupIntervalHours || 24));
      }
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const toggleAuto = async (enabled: boolean) => {
    setBusy('auto-config');
    setError(null);
    try {
      const next = await api.settings.save({ autoBackupEnabled: enabled });
      setSettings(next);
      setAutoStatus(await api.backups.status().catch(() => null));
      push(enabled ? 'Sauvegardes automatiques activées.' : 'Sauvegardes automatiques désactivées.', 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const saveAutoInterval = async () => {
    setBusy('auto-config');
    setError(null);
    try {
      const hours = Math.min(168, Math.max(1, Math.round(Number(autoInterval) || 24)));
      const next = await api.settings.save({ autoBackupIntervalHours: hours });
      setSettings(next);
      setAutoInterval(String(next.autoBackupIntervalHours || hours));
      setAutoStatus(await api.backups.status().catch(() => null));
      push(`Intervalle des sauvegardes : ${next.autoBackupIntervalHours || hours} h.`, 'success');
      window.dispatchEvent(new Event('nexus:refresh'));
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const runAutoNow = async () => {
    setBusy('auto-run');
    setError(null);
    try {
      const result = await api.backups.runAuto();
      await refresh();
      if (result.ok) push(`Sauvegarde vérifiée : ${result.name || 'ok'}${result.removed?.length ? `, ${result.removed.length} ancienne(s) supprimée(s)` : ''}.`, 'success');
      else push(result.error || 'Sauvegarde automatique en échec.', 'error');
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const create = async () => {
    setBusy('create');
    setError(null);
    try {
      const result = await api.backups.create();
      await refresh();
      const warning = result.warnings.length ? ` ${result.warnings.join(' ')}` : '';
      push(`Sauvegarde complète créée : ${result.files} fichier(s), ${formatBytes(result.bytes)}.${warning}`, result.warnings.length ? 'info' : 'success');
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const drill = async (name: string) => {
    setBusy(`drill-${name}`);
    setError(null);
    try {
      const result = await api.backups.drill(name);
      setDrills((current) => ({ ...current, [name]: result }));
      push(
        result.ok ? `Test de restauration réussi : ${result.checked} fichier(s) vérifié(s).` : `Test en échec : ${result.problems.slice(0, 2).join(' ')}`,
        result.ok ? 'success' : 'error',
      );
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const restore = async () => {
    if (!restoreTarget) return;
    const name = restoreTarget.name;
    setBusy(`restore-${name}`);
    setError(null);
    try {
      const result = await api.backups.restore(name);
      setRestoreTarget(null);
      await refresh();
      window.dispatchEvent(new Event('nexus:refresh'));
      push(`Restauration terminée : ${result.restored} fichier(s)${result.brainRestored ? ', cerveau restauré' : ''}.`, 'success');
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <Archive className="h-4 w-4 text-neon" aria-hidden="true" /> Sauvegarde complète et test de restauration
      </h2>
      <p className="mb-3 text-sm text-ink-dim">
        Copie le fichier de données chiffré, qui contient les clés API et la clé réseau Magnitude
        chiffrées par Windows, le coffre chiffré, la clé locale des artefacts protégée par Windows
        et les fichiers de travail chiffrés : traces, audit, index, mémoire projet, plannings,
        auto-évolution, autonomie, notifications, transactions, captures et exécutions. Le
        manifeste et le cerveau Obsidian restent en clair dans la sauvegarde. Chaque sauvegarde
        peut être vérifiée sans toucher aux données actuelles.
      </p>
      <div className="mb-3 rounded-xl border border-line bg-panel-2 p-3">
        <p className="text-sm font-semibold">Sauvegardes automatiques vérifiées</p>
        <p className="mt-1 text-xs text-ink-dim">
          Crée une sauvegarde chiffrée à intervalle régulier, teste sa restauration dans un dossier temporaire, garde les trois dernières et prévient en cas d’échec.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-xs">
            <input
              type="checkbox"
              checked={settings?.autoBackupEnabled !== false}
              disabled={busy !== '' || !settings}
              onChange={(event) => void toggleAuto(event.target.checked)}
              className="h-4 w-4 accent-cyan-400"
            />
            Activer les sauvegardes automatiques
          </label>
          <label className="flex items-center gap-2 text-xs text-ink-dim">
            Toutes les
            <input
              type="number"
              min={1}
              max={168}
              value={autoInterval}
              disabled={busy !== '' || !settings}
              onChange={(event) => setAutoInterval(event.target.value)}
              className="w-20 rounded-lg border border-line bg-panel-2 px-2 py-1.5 font-mono text-xs text-ink"
              aria-label="Intervalle des sauvegardes automatiques en heures"
            />
            heures
            <button
              type="button"
              onClick={() => void saveAutoInterval()}
              disabled={busy !== '' || !settings}
              className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink transition hover:bg-panel disabled:opacity-50"
            >
              Enregistrer l’intervalle
            </button>
          </label>
          <button
            type="button"
            onClick={() => void runAutoNow()}
            disabled={busy !== ''}
            className="inline-flex items-center gap-2 rounded-lg border border-neon/40 px-3 py-1.5 text-xs font-semibold text-neon transition hover:bg-neon/10 disabled:opacity-50"
          >
            {busy === 'auto-run' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            Créer et vérifier maintenant
          </button>
        </div>
        {autoStatus && (
          <p className="mt-2 text-xs text-ink-dim">
            {autoStatus.lastSuccessAt ? `Dernière réussite : ${formatDate(autoStatus.lastSuccessAt)}` : 'Aucune sauvegarde automatique encore.'}
            {autoStatus.nextDueAt ? ` · prochaine prévue : ${formatDate(autoStatus.nextDueAt)}` : ''}
            {autoStatus.lastDrill ? ` · dernier test : ${autoStatus.lastDrill.ok ? 'réussi' : 'en échec'}` : ''}
            {autoStatus.lastError ? ` · dernière erreur : ${autoStatus.lastError}` : ''}
          </p>
        )}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void create()}
          disabled={busy !== ''}
          className="inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
        >
          {busy === 'create' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Archive className="h-4 w-4" aria-hidden="true" />}
          Créer une sauvegarde complète
        </button>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={busy !== ''}
          className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-50"
        >
          Actualiser
        </button>
      </div>
      {backups.length === 0 ? (
        <p className="text-sm text-ink-dim">Aucune sauvegarde complète pour le moment.</p>
      ) : (
        <ul className="space-y-2">
          {backups.map((backup) => {
            const result = drills[backup.name];
            return (
              <li key={backup.name} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{formatDate(backup.createdAt)}</p>
                    <p className="break-all font-mono text-[11px] text-ink-dim">
                      {backup.name} · {backup.files} fichier(s) · {formatBytes(backup.bytes)}
                      {backup.brainIncluded ? ' · cerveau inclus' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void drill(backup.name)}
                      disabled={busy !== ''}
                      className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-neon/50 disabled:opacity-50"
                    >
                      {busy === `drill-${backup.name}` ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                      Tester la restauration
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestoreTarget(backup)}
                      disabled={busy !== ''}
                      className="inline-flex items-center gap-2 rounded-lg border border-amber-400/30 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/10 disabled:opacity-50"
                    >
                      {busy === `restore-${backup.name}` ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                      Restaurer
                    </button>
                  </div>
                </div>
                {result && (
                  <p className={`mt-2 flex items-start gap-1.5 text-xs ${result.ok ? 'text-neon-lime' : 'text-rose-200'}`}>
                    {result.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    {result.ok
                      ? `Test réussi : ${result.checked} fichier(s) copié(s) dans un dossier temporaire, empreintes et JSON vérifiés.`
                      : `Problèmes : ${result.problems.join(' ')}`}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restaurer cette sauvegarde complète ?"
        message="Les données actuelles seront remplacées par celles de la sauvegarde après vérification des empreintes. Une nouvelle sauvegarde de sécurité est créée avant. Le coffre est verrouillé après restauration. La clé API est incluse sous forme chiffrée par Windows : elle revient si ce compte Windows peut déchiffrer le fichier. Sinon, vous devrez la saisir à nouveau."
        confirmLabel="Restaurer"
        busy={busy.startsWith('restore-')}
        onConfirm={() => void restore()}
        onCancel={() => {
          if (!busy.startsWith('restore-')) setRestoreTarget(null);
        }}
      />
    </section>
  );
}
