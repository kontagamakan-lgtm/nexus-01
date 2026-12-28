import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  CheckCircle2,
  Download,
  FolderOpen,
  Globe,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { useToast } from '../components/toast-context';
import { api, errorMessage } from '../lib/ipc';
import { formatDate } from '../lib/constants';
import type {
  BrowserJournalResult,
  HealthStatus,
  HealthTestResult,
  UpdateStatus,
} from '../lib/types';

function yesNo(value: boolean): string {
  return value ? 'activé' : 'désactivé';
}

function updateSummary(status: UpdateStatus): string {
  switch (status.state) {
    case 'disabled':
      return 'Mise à jour automatique disponible seulement dans l’application installée.';
    case 'checking':
      return 'Vérification de latest.yml en cours…';
    case 'not-available':
      return 'NEXUS-01 est à jour.';
    case 'available':
      return `Version ${status.availableVersion || 'suivante'} disponible. Téléchargement en attente de votre accord.`;
    case 'downloading':
      return `Téléchargement de la version ${status.availableVersion || 'suivante'} : ${Math.round(status.percent || 0)} %.`;
    case 'downloaded':
      return `Version ${status.availableVersion || 'suivante'} téléchargée. Installation en attente de votre accord.`;
    case 'installing':
      return 'Installation en cours. NEXUS-01 va redémarrer.';
    case 'error':
      return `Mise à jour impossible : ${status.lastError || 'erreur inconnue.'}`;
    default:
      return 'Vérification automatique de latest.yml au démarrage.';
  }
}

export default function Health() {
  const { push } = useToast();
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const [journal, setJournal] = useState<BrowserJournalResult | null>(null);
  const [testResult, setTestResult] = useState<HealthTestResult | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [busyUpdate, setBusyUpdate] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [health, browser, updater] = await Promise.all([
        api.health.status(),
        api.browser.journal().catch(() => null),
        api.updater.status().catch(() => null),
      ]);
      setStatus(health);
      if (browser) setJournal(browser);
      if (updater) setUpdateStatus(updater);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    const off = api.updater.onState((next) => {
      if (next) setUpdateStatus(next);
    });
    return () => {
      if (typeof off === 'function') off();
    };
  }, []);

  const testNow = async () => {
    setTesting(true);
    setError(null);
    try {
      const result = await api.health.test('all');
      setTestResult(result);
      const failed = Object.values(result.results).filter((row) => row && !row.ok).length;
      push(
        failed === 0 ? 'Tests écriture, web et navigateur réussis.' : `${failed} test(s) en échec.`,
        failed === 0 ? 'success' : 'error',
      );
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setTesting(false);
    }
  };

  const exportDiagnostic = async () => {
    setExporting(true);
    try {
      const result = await api.health.exportDiagnostic();
      if (result.canceled) push('Export du diagnostic annulé.', 'info');
      else push(`Diagnostic exporté sans secret : ${result.path || 'fichier JSON'}.`, 'success');
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setExporting(false);
    }
  };

  const checkUpdates = async () => {
    setCheckingUpdate(true);
    setError(null);
    try {
      const next = await api.updater.check();
      if (next) setUpdateStatus(next);
      if (next?.state === 'error') {
        push(next.lastError || 'Vérification de mise à jour impossible.', 'error');
      } else if (next?.state === 'available') {
        push(`Mise à jour ${next.availableVersion} disponible.`, 'success');
      } else if (next?.state === 'disabled') {
        push('Mise à jour automatique disponible seulement dans l’application installée.', 'info');
      } else {
        push('NEXUS-01 est à jour.', 'info');
      }
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const downloadUpdate = async () => {
    setBusyUpdate(true);
    setError(null);
    try {
      const next = await api.updater.download();
      if (next) setUpdateStatus(next);
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
    } finally {
      setBusyUpdate(false);
    }
  };

  const installUpdate = async () => {
    setBusyUpdate(true);
    setError(null);
    try {
      const next = await api.updater.install();
      if (next) setUpdateStatus(next);
    } catch (err) {
      setError(errorMessage(err));
      push(errorMessage(err), 'error');
      setBusyUpdate(false);
    }
  };

  const clearJournal = async () => {
    setClearing(true);
    try {
      await api.browser.clearJournal();
      setJournal({ entries: [], total: 0 });
      push('Journal des sites visités effacé.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setClearing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <div key={index} className="h-32 animate-pulse rounded-2xl border border-line bg-panel" />
        ))}
      </div>
    );
  }

  const lastTest = status?.lastBackupTest;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Activity className="h-4 w-4 text-neon" aria-hidden="true" /> Santé de NEXUS
            </h2>
            <p className="mt-1 text-sm text-ink-dim">
              Vue claire des réglages utiles, des tests réels et du diagnostic sans secret.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Actualiser
            </button>
            <button
              type="button"
              onClick={() => void testNow()}
              disabled={testing}
              className="inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
            >
              {testing ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              Tester maintenant
            </button>
            <button
              type="button"
              onClick={() => void exportDiagnostic()}
              disabled={exporting}
              className="inline-flex items-center gap-2 rounded-lg border border-neon/40 px-3 py-2 text-sm font-semibold text-neon transition hover:bg-neon/10 disabled:opacity-50"
            >
              {exporting ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
              Exporter le diagnostic
            </button>
          </div>
        </div>
        {error && (
          <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}
        {status && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-xl border border-line bg-panel-2 p-3 text-xs">
              <p className="text-ink-dim">Version installée</p>
              <p className="mt-1 font-mono text-base font-semibold text-ink">NEXUS-01 {status.version || 'inconnue'}</p>
              <p className="mt-0.5 text-ink-dim">{status.platform} · {status.arch}</p>
            </div>
            <div className="rounded-xl border border-line bg-panel-2 p-3 text-xs">
              <p className="flex items-center gap-1.5 text-ink-dim"><FolderOpen className="h-3.5 w-3.5" aria-hidden="true" /> Dossier autorisé</p>
              <p className="mt-1 break-all font-mono text-ink">{status.allowedRoot || 'Aucun dossier autorisé.'}</p>
              <p className="mt-0.5 text-ink-dim">Web {yesNo(status.webEnabled)} · navigateur {yesNo(status.browserEnabled)} · shell {yesNo(status.shellEnabled)}</p>
            </div>
            <div className="rounded-xl border border-line bg-panel-2 p-3 text-xs">
              <p className="flex items-center gap-1.5 text-ink-dim"><Globe className="h-3.5 w-3.5" aria-hidden="true" /> Domaines autorisés</p>
              <p className="mt-1 break-words font-mono text-ink">
                {status.allowedDomains.length === 0
                  ? 'Aucun domaine autorisé.'
                  : status.allowedDomains.includes('*')
                    ? 'Tous les sites publics (*) · clics et formulaires confirmés.'
                    : status.allowedDomains.join(', ')}
              </p>
              <p className="mt-0.5 text-ink-dim">Autonomie {yesNo(status.autonomyMode)}{status.autonomyAllowDangerous ? ' · outils dangereux autorisés' : ''}</p>
            </div>
            <div className="rounded-xl border border-line bg-panel-2 p-3 text-xs">
              <p className="flex items-center gap-1.5 text-ink-dim"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Modèles actifs</p>
              {status.activeModels.length === 0 ? (
                <p className="mt-1 text-amber-100">Aucun modèle actif.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {status.activeModels.map((model) => (
                    <li key={model.id || model.api_model} className="break-words">
                      <span className="font-semibold text-ink">{model.name}</span>
                      <span className="font-mono text-ink-dim"> · {model.api_model}{model.provider ? ` · ${model.provider}` : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-line bg-panel-2 p-3 text-xs">
              <p className="flex items-center gap-1.5 text-ink-dim"><Archive className="h-3.5 w-3.5" aria-hidden="true" /> Dernier test de sauvegarde</p>
              {lastTest ? (
                <>
                  <p className={`mt-1 font-semibold ${lastTest.ok ? 'text-neon-lime' : 'text-rose-200'}`}>
                    {lastTest.ok ? 'Réussi' : 'Échec'} · {lastTest.checked} fichier(s) vérifié(s)
                  </p>
                  <p className="mt-0.5 break-all font-mono text-ink-dim">{lastTest.name} · {formatDate(lastTest.at)}</p>
                  {lastTest.problems.length > 0 && <p className="mt-1 text-rose-200">{lastTest.problems.slice(0, 2).join(' ')}</p>}
                </>
              ) : (
                <p className="mt-1 text-amber-100">Aucun test de sauvegarde enregistré.</p>
              )}
            </div>
            <div className="rounded-xl border border-line bg-panel-2 p-3 text-xs">
              <p className="flex items-center gap-1.5 text-ink-dim"><Archive className="h-3.5 w-3.5" aria-hidden="true" /> Sauvegardes automatiques</p>
              <p className={`mt-1 font-semibold ${status.autoBackup.enabled ? 'text-neon-lime' : 'text-amber-100'}`}>
                {status.autoBackup.enabled ? `Activées toutes les ${status.autoBackup.intervalHours} h` : 'Désactivées'} · {status.autoBackup.keep} dernières conservées
              </p>
              <p className="mt-0.5 font-mono text-ink-dim">
                {status.autoBackup.lastSuccessAt ? `Dernière réussite : ${formatDate(status.autoBackup.lastSuccessAt)}` : 'Aucune sauvegarde automatique encore.'}
              </p>
              {status.autoBackup.lastError && <p className="mt-1 text-rose-200">Dernière erreur : {status.autoBackup.lastError}</p>}
            </div>
          </div>
        )}
        {testResult && (
          <div className="mt-4 rounded-xl border border-line bg-panel-2 p-3">
            <p className="text-xs font-semibold text-ink">Résultat de « Tester maintenant » · {formatDate(testResult.at)}</p>
            <ul className="mt-2 space-y-1.5 text-xs">
              {Object.entries(testResult.results).map(([key, row]) => (
                row && (
                  <li key={key} className={`flex items-start gap-2 ${row.ok ? 'text-neon-lime' : 'text-rose-200'}`}>
                    {row.ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    <span><span className="font-semibold">{row.label}</span> : {row.detail}</span>
                  </li>
                )
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Download className="h-4 w-4 text-neon" aria-hidden="true" /> Mises à jour
            </h2>
            <p className="mt-1 text-sm text-ink-dim">
              Vérifie latest.yml sur la page des versions, puis télécharge et installe seulement avec votre accord.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void checkUpdates()}
              disabled={checkingUpdate || !updateStatus?.canCheck}
              className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-50"
            >
              {checkingUpdate ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              Vérifier maintenant
            </button>
            {updateStatus?.canDownload && (
              <button
                type="button"
                onClick={() => void downloadUpdate()}
                disabled={busyUpdate}
                className="inline-flex items-center gap-2 rounded-lg bg-neon px-3 py-2 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
              >
                {busyUpdate ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                Télécharger la mise à jour
              </button>
            )}
            {updateStatus?.canInstall && (
              <button
                type="button"
                onClick={() => void installUpdate()}
                disabled={busyUpdate}
                className="inline-flex items-center gap-2 rounded-lg bg-neon px-3 py-2 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
              >
                {busyUpdate ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                Installer et redémarrer
              </button>
            )}
          </div>
        </div>
        {updateStatus ? (
          <div className="rounded-xl border border-line bg-panel-2 p-3 text-xs">
            <p
              className={`font-semibold ${
                updateStatus.state === 'error'
                  ? 'text-rose-200'
                  : updateStatus.state === 'downloaded'
                    ? 'text-neon-lime'
                    : 'text-ink'
              }`}
            >
              {updateSummary(updateStatus)}
            </p>
            {updateStatus.state === 'downloading' && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-panel">
                <div
                  className="h-full bg-neon transition-[width] duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, Math.round(updateStatus.percent || 0)))}%` }}
                />
              </div>
            )}
            <p className="mt-1 font-mono text-ink-dim">
              Version actuelle : NEXUS-01 {updateStatus.currentVersion || status?.version || 'inconnue'}
              {updateStatus.availableVersion ? ` · version disponible : ${updateStatus.availableVersion}` : ''}
              {updateStatus.lastCheckAt ? ` · dernière vérification : ${formatDate(updateStatus.lastCheckAt)}` : ''}
            </p>
            {updateStatus.releaseName && (
              <p className="mt-1 text-ink-dim">Publication : {updateStatus.releaseName}</p>
            )}
            <p className="mt-1 text-ink-dim">
              Aucune donnée personnelle n’est envoyée. Le téléchargement puis l’installation demandent votre accord.
            </p>
          </div>
        ) : (
          <p className="text-sm text-ink-dim">État de la mise à jour indisponible.</p>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Globe className="h-4 w-4 text-neon" aria-hidden="true" /> Journal simple des sites visités
          </h2>
          <button
            type="button"
            onClick={() => void clearJournal()}
            disabled={clearing || !journal || journal.entries.length === 0}
            className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink transition hover:bg-panel-2 disabled:opacity-40"
          >
            {clearing ? 'Effacement…' : 'Effacer le journal'}
          </button>
        </div>
        <p className="mb-3 text-sm text-ink-dim">
          Chaque ouverture de page et chaque clic de navigation sont notés localement, dans un fichier chiffré.
        </p>
        {!journal || journal.entries.length === 0 ? (
          <p className="text-sm text-ink-dim">Aucun site visité pour le moment.</p>
        ) : (
          <ul className="space-y-1.5 text-xs">
            {journal.entries.map((entry, index) => (
              <li key={`${entry.at}-${index}`} className="rounded-lg border border-line bg-panel-2 px-2.5 py-1.5">
                <span className="font-mono text-ink-dim">{formatDate(entry.at)}</span> · <span className="font-semibold text-ink">{entry.host || entry.url}</span> · {entry.action}{entry.title ? ` · ${entry.title.slice(0, 90)}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
