import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, LoaderCircle, RefreshCw, TriangleAlert, Wrench } from 'lucide-react';
import { api, errorMessage } from '../lib/ipc';
import type {
  ExternalToolInstallResult,
  ExternalToolsStatus,
} from '../lib/types';

const secondaryButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink transition hover:border-neon/50 hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * Assistant d’installation des outils externes : utilisé au premier démarrage
 * et relancé depuis Paramètres. Détecte les outils externes et installe tous
 * les outils manquants en un clic, depuis leurs sources officielles.
 * Obsidian reste volontairement hors de cette liste (géré à l'étape 4).
 */
export default function ExternalToolsSetup() {
  const [status, setStatus] = useState<ExternalToolsStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [results, setResults] = useState<Record<string, ExternalToolInstallResult>>({});
  const [notice, setNotice] = useState('');
  const [restartNeeded, setRestartNeeded] = useState(false);

  const refresh = useCallback(async (announce = false) => {
    setLoading(true);
    setLoadError('');
    try {
      const next = await api.tools.status();
      setStatus(next);
      if (announce) {
        setNotice(
          next.allInstalled
            ? 'Tous les outils externes sont installés.'
            : `${next.missing} outil(s) externe(s) manquant(s).`,
        );
      }
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    api.tools
      .status()
      .then((next) => {
        if (alive) setStatus(next);
      })
      .catch((err) => {
        if (alive) setLoadError(errorMessage(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const items = status?.items || [];
  const missingInstallable = items.filter((item) => !item.installed && item.installable);
  const installedCount = items.filter((item) => item.installed).length;
  const busyItem = items.find((item) => item.id === busyId);
  const busy = Boolean(busyId);

  const updateYtdlp = async () => {
    if (busy || loading) return;
    if (typeof window !== 'undefined' && !window.confirm('Mettre à jour yt-dlp depuis la source officielle GitHub avec vérification SHA-256 ?')) {
      return;
    }
    setBusyId('yt-dlp-update');
    setNotice('');
    setRestartNeeded(false);
    try {
      const result = await api.tools.update('yt-dlp', true);
      setResults((previous) => ({ ...previous, 'yt-dlp': result }));
      await refresh(false);
      setNotice(result.message);
      if (!result.ok) setRestartNeeded(false);
    } catch (err) {
      const message = errorMessage(err);
      setResults((previous) => ({
        ...previous,
        'yt-dlp': { id: 'yt-dlp', ok: false, installed: false, alreadyInstalled: false, restartRequired: false, message },
      }));
      setNotice('Mise à jour de yt-dlp impossible.');
    } finally {
      setBusyId('');
    }
  };

  const installMissing = async () => {
    if (busy || loading) return;
    const targets = (status?.items || []).filter((item) => !item.installed && item.installable);
    if (targets.length === 0) return;
    setBusyId('');
    setResults({});
    setNotice('');
    setRestartNeeded(false);
    let successes = 0;
    let failures = 0;
    let restart = false;

    for (const item of targets) {
      setBusyId(item.id);
      try {
        const result = await api.tools.install(item.id);
        setResults((previous) => ({ ...previous, [item.id]: result }));
        if (result.restartRequired) {
          restart = true;
          setRestartNeeded(true);
        }
        if (result.ok) successes += 1;
        else failures += 1;
        if (result.installed) {
          setStatus((previous) => (previous ? {
            ...previous,
            items: previous.items.map((entry) => (entry.id === item.id
              ? { ...entry, installed: true, installable: false, detail: '' }
              : entry)),
          } : previous));
        }
      } catch (err) {
        failures += 1;
        const message = errorMessage(err);
        setResults((previous) => ({
          ...previous,
          [item.id]: {
            id: item.id,
            ok: false,
            installed: false,
            alreadyInstalled: false,
            restartRequired: false,
            message,
          },
        }));
      }
    }

    setBusyId('');
    await refresh(false);
    if (successes > 0 && failures === 0) {
      setNotice(`${successes} outil(s) installé(s).`);
    } else if (successes > 0) {
      setNotice(`${successes} outil(s) installé(s), ${failures} en échec.`);
    } else if (failures > 0) {
      setNotice(`Aucun outil installé (${failures} échec(s)). Corrigez les messages ci-dessous puis réessayez.`);
    }
    if (restart) setRestartNeeded(true);
  };

  return (
    <section
      aria-labelledby="external-tools-heading"
      aria-busy={busy || loading}
      className="rounded-2xl border border-line bg-panel p-5"
    >
      <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="external-tools-heading" className="flex items-center gap-2 text-sm font-semibold">
            <Wrench className="h-4 w-4 text-neon" aria-hidden="true" /> Outils externes
          </h2>
          <p className="mt-1 text-sm text-ink-dim">
            NEXUS-01 vérifie les outils externes au premier démarrage et depuis Paramètres.
            Un clic installe tous les outils manquants depuis leurs sources officielles.
            Si Rust ou cargo manque pour Sculta Print, la commande officielle s’affiche.
            Windows peut demander une confirmation administrateur (UAC).
          </p>
        </div>
        {status && (
          <span className="shrink-0 rounded-full border border-line bg-panel-2 px-2.5 py-1 text-xs text-ink-dim">
            {installedCount}/{items.length} prêts
          </span>
        )}
      </div>

      {loading && !status && (
        <p className="mt-3 flex items-center gap-2 text-sm text-ink-dim" role="status">
          <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> Vérification des outils externes…
        </p>
      )}

      {loadError && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
        >
          <span className="flex items-center gap-2">
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            Vérification impossible : {loadError}
          </span>
          <button type="button" className={secondaryButton} onClick={() => void refresh(true)} disabled={loading || busy}>
            Réessayer
          </button>
        </div>
      )}

      {status && (
        <>
          {!loadError && status.allInstalled && (
            <p className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-panel-2 px-3 py-2 text-xs text-ink-dim" role="status">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-neon" aria-hidden="true" />
              Tous les outils externes sont détectés.
            </p>
          )}

          <ul className="mt-3 space-y-2">
            {items.map((item) => {
              const result = results[item.id];
              const manualFallback = item.method === 'manual' || (item.method === 'cargo' && !item.installable);
              const badge = item.installed
                ? 'Installé'
                : item.installable
                  ? 'À installer'
                  : manualFallback
                    ? 'Manuel'
                    : 'Indisponible';
              const badgeClass = item.installed
                ? 'border-neon/50 bg-neon/10 text-neon'
                : item.installable
                  ? 'border-line bg-panel-2 text-ink-dim'
                  : manualFallback
                    ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                    : 'border-rose-400/40 bg-rose-500/10 text-rose-200';
              return (
                <li key={item.id} className="rounded-xl border border-line bg-panel-2/40 px-3 py-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {item.label}
                        {busyId === item.id && (
                          <LoaderCircle className="ml-2 inline h-3.5 w-3.5 animate-spin text-neon" aria-hidden="true" />
                        )}
                      </p>
                      <p className="text-xs text-ink-dim">{item.description}{item.optional ? ' · Optionnel' : ''}</p>
                      {item.installed && item.detail && (
                        <p className="mt-1 break-all font-mono text-[11px] text-ink-dim">
                          {item.detail}{item.version ? ` · version ${item.version}` : ''}
                        </p>
                      )}
                      {!item.installed && item.note && (
                        <p className="mt-1 text-xs text-ink-dim">{item.note}</p>
                      )}
                      {!item.installed && item.version && (
                        <p className="mt-1 text-xs text-ink-dim">Version : {item.version}</p>
                      )}
                      {!item.installed && !item.installable && item.detail && (
                        <p className="mt-1 text-xs text-amber-200">{item.detail}</p>
                      )}
                      {item.id === 'yt-dlp' && item.installed && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            className={secondaryButton}
                            onClick={() => void updateYtdlp()}
                            disabled={loading || busy}
                          >
                            {busyId === 'yt-dlp-update'
                              ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                            Mettre à jour yt-dlp
                          </button>
                          <span className="text-[11px] text-ink-dim">Manuel · SHA-256 vérifiée · aucune mise à jour -U.</span>
                        </div>
                      )}
                      {!item.installed && item.command && (
                        <div className="mt-2 rounded-lg border border-line bg-panel-2 px-2.5 py-2">
                          <p className="text-[11px] text-ink-dim">Commande officielle à exécuter :</p>
                          <code className="mt-0.5 block select-all break-all font-mono text-xs text-ink">
                            {item.command}
                          </code>
                        </div>
                      )}
                      {result && (
                        <p
                          className={`mt-1 text-xs ${result.ok ? 'text-neon' : 'text-rose-300'}`}
                          role="status"
                        >
                          {result.message}
                        </p>
                      )}
                    </div>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] ${badgeClass}`}>
                      {badge}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void installMissing()}
              disabled={loading || busy || missingInstallable.length === 0}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neon/60 bg-neon/10 px-3 py-2 text-xs font-semibold text-neon transition hover:bg-neon/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? (
                <>
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  {busyId === 'yt-dlp-update' ? 'Mise à jour de yt-dlp…' : `Installation de ${busyItem?.label || 'l’outil'}…`}
                </>
              ) : (
                <>
                  <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  Installer les outils manquants
                </>
              )}
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={() => void refresh(true)}
              disabled={loading || busy}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Vérifier à nouveau
            </button>
          </div>

          {(notice || loading) && (
            <p className="mt-2 text-xs text-ink-dim" role="status" aria-live="polite">
              {loading && busy ? '' : notice || (loading ? 'Vérification en cours…' : '')}
            </p>
          )}
          {restartNeeded && (
            <p className="mt-2 text-xs text-amber-200" role="status">
              Redémarrez NEXUS-01 pour actualiser PATH et les variables d’environnement.
            </p>
          )}
          <p className="mt-2 text-[11px] text-ink-dim">
            Obsidian reste géré séparément à l’étape 4.
          </p>
        </>
      )}
    </section>
  );
}
