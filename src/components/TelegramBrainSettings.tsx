import { useEffect, useState } from 'react';
import { KeyRound, LoaderCircle, LogOut, RefreshCw, Send } from 'lucide-react';
import { useToast } from './toast-context';
import { formatBytes } from '../lib/constants';
import { api, errorMessage } from '../lib/ipc';
import type { TelegramAutoSyncMode, TelegramBrainStatus, TelegramSyncResult } from '../lib/types';

export default function TelegramBrainSettings({ brainEnabled = false }: { brainEnabled?: boolean }) {
  const { push } = useToast();
  const [status, setStatus] = useState<TelegramBrainStatus | null>(null);
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [hint, setHint] = useState('');
  const [channel, setChannel] = useState('');
  const [folder, setFolder] = useState('03_Telegram');
  const [autoSync, setAutoSync] = useState<TelegramAutoSyncMode>('off');
  const [autoSyncInterval, setAutoSyncInterval] = useState('60');
  const [step, setStep] = useState<'idle' | 'code'>('idle');
  const [busy, setBusy] = useState('');
  const [lastResult, setLastResult] = useState<TelegramSyncResult | null>(null);

  const applyStatus = (next: TelegramBrainStatus | null | undefined) => {
    if (!next) return;
    setStatus(next);
    setAutoSync(next.autoSync || 'off');
    setAutoSyncInterval(String(next.autoSyncInterval || 60));
  };

  const refreshStatus = async () => {
    try {
      applyStatus(await api.telegram.status());
    } catch {
      /* l'ancien état reste affiché */
    }
  };

  useEffect(() => {
    let alive = true;
    api.telegram
      .status()
      .then((next) => {
        if (!alive || !next) return;
        setStatus(next);
        setChannel(next.channel || '');
        setFolder(next.folder || '03_Telegram');
        setAutoSync(next.autoSync || 'off');
        setAutoSyncInterval(String(next.autoSyncInterval || 60));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const startLogin = async () => {
    setBusy('login');
    try {
      const result = await api.telegram.loginStart({
        apiId: Number(apiId),
        apiHash: apiHash.trim(),
        phone: phone.trim(),
      });
      setCode('');
      setPassword('');
      setHint('');
      setStep('code');
      push(
        result.isCodeViaApp
          ? 'Code Telegram envoyé dans votre application Telegram.'
          : 'Code Telegram envoyé sur votre téléphone.',
        'success',
      );
      await refreshStatus();
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const submitCode = async () => {
    setBusy('code');
    try {
      const result = await api.telegram.loginCode({
        code: code.trim(),
        ...(password ? { password } : {}),
      });
      if (result.needPassword) {
        setHint(result.hint || '');
        push('Ce compte demande le mot de passe 2FA.', 'info');
        return;
      }
      applyStatus(result.status);
      setStep('idle');
      setCode('');
      setPassword('');
      setApiHash('');
      setHint('');
      push('Compte Telegram connecté.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const saveSettings = async () => {
    setBusy('save');
    try {
      const next = await api.telegram.save({
        channel,
        folder,
        autoSync,
        autoSyncInterval: Number(autoSyncInterval) || 60,
      });
      applyStatus(next);
      if (next) {
        setChannel(next.channel || '');
        setFolder(next.folder || '03_Telegram');
      }
      push('Réglages Telegram enregistrés.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const sync = async () => {
    setBusy('sync');
    try {
      const result = await api.telegram.sync({});
      setLastResult(result);
      await refreshStatus();
      push(
        `Synchronisation Telegram : ${result.downloaded} fichier(s), ${formatBytes(result.bytes)}.`,
        'success',
      );
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const ignoreFailed = async () => {
    const failed = lastResult?.failed || [];
    if (failed.length === 0) return;
    setBusy('ignore');
    try {
      await api.telegram.ignore({ ids: failed.map((file) => file.id) });
      const result = await api.telegram.sync({});
      setLastResult(result);
      await refreshStatus();
      push(
        `${failed.length} fichier(s) ignoré(s) définitivement. Synchronisation : ${result.downloaded} fichier(s), ${formatBytes(result.bytes)}.`,
        'success',
      );
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const logout = async () => {
    setBusy('logout');
    try {
      const next = await api.telegram.logout();
      applyStatus(next);
      setStep('idle');
      setCode('');
      setPassword('');
      setApiHash('');
      setHint('');
      setLastResult(null);
      push('Compte Telegram déconnecté.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const loggedIn = Boolean(status?.loggedIn);
  const lastSync = status?.lastSyncAt ? new Date(status.lastSyncAt) : null;
  const lastSyncLabel =
    lastSync && !Number.isNaN(lastSync.getTime()) ? lastSync.toLocaleString('fr-FR') : '';

  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold text-ink">
          <Send className="h-4 w-4 text-neon" aria-hidden="true" /> Telegram vers le cerveau
        </h3>
        {loggedIn ? (
          <span className="rounded-full border border-neon/40 bg-neon/10 px-2 py-0.5 text-[11px] text-neon">
            Connecté{status?.accountName ? ` : ${status.accountName}` : ''}
          </span>
        ) : (
          <span className="rounded-full border border-line bg-panel-2 px-2 py-0.5 text-[11px] text-ink-dim">
            Non connecté
          </span>
        )}
      </div>
      <p className="mb-3 text-xs text-ink-dim">
        Lisez un canal Telegram privé avec votre compte personnel et copiez les notes Markdown, TXT
        et JSON dans le cerveau. La synchronisation est manuelle et ne fait qu’écrire dans le
        sous-dossier choisi. Les secrets restent chiffrés et hors auto-évolution.
      </p>
      {status?.lastSyncAt ? (
        <p className="mb-3 text-xs text-ink-dim">
          Dernière synchronisation : {lastSyncLabel} · {status.syncedFiles} fichier(s) ·{' '}
          {formatBytes(status.syncedBytes)}
        </p>
      ) : null}
      {status?.lastError ? (
        <p role="alert" className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {status.lastError}
        </p>
      ) : null}

      {!loggedIn ? (
        <div className="space-y-3">
          <p className="text-xs text-ink-dim">
            Créez une application sur my.telegram.org pour obtenir api_id et api_hash. Le code et le
            mot de passe 2FA ne sont jamais envoyés aux modèles.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="telegram-api-id" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                api_id
              </label>
              <input
                id="telegram-api-id"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={apiId}
                onChange={(event) => setApiId(event.target.value)}
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2 font-mono text-sm focus:border-neon/60"
              />
            </div>
            <div>
              <label htmlFor="telegram-api-hash" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                api_hash
              </label>
              <input
                id="telegram-api-hash"
                type="password"
                autoComplete="off"
                value={apiHash}
                onChange={(event) => setApiHash(event.target.value)}
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2 font-mono text-sm focus:border-neon/60"
              />
            </div>
            <div>
              <label htmlFor="telegram-phone" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                Téléphone
              </label>
              <input
                id="telegram-phone"
                type="tel"
                autoComplete="off"
                placeholder="+213..."
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm focus:border-neon/60"
              />
            </div>
          </div>
          {step === 'idle' ? (
            <button
              type="button"
              onClick={() => void startLogin()}
              disabled={busy !== '' || !apiId.trim() || !apiHash.trim() || !phone.trim()}
              className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              {busy === 'login' ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              )}
              Envoyer le code Telegram
            </button>
          ) : (
            <div className="space-y-3 rounded-xl border border-line bg-panel-2 p-3">
              <p className="text-xs text-ink-dim">
                Saisissez le code reçu sur votre téléphone. Si la double authentification est active,
                saisissez aussi votre mot de passe 2FA.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="telegram-code" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                    Code Telegram
                  </label>
                  <input
                    id="telegram-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    className="w-full rounded-xl border border-line bg-panel px-3 py-2 font-mono text-sm focus:border-neon/60"
                  />
                </div>
                <div>
                  <label htmlFor="telegram-password" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                    Mot de passe 2FA (si activé)
                  </label>
                  <input
                    id="telegram-password"
                    type="password"
                    autoComplete="off"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm focus:border-neon/60"
                  />
                </div>
              </div>
              {hint ? <p className="text-xs text-ink-dim">Indice 2FA : {hint}</p> : null}
              <button
                type="button"
                onClick={() => void submitCode()}
                disabled={busy !== '' || !code.trim()}
                className="inline-flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 text-sm font-semibold text-ink transition hover:bg-void disabled:opacity-40"
              >
                {busy === 'code' ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                )}
                Valider le code Telegram
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="telegram-channel" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                Canal Telegram
              </label>
              <input
                id="telegram-channel"
                type="text"
                autoComplete="off"
                placeholder="@canal, titre du canal ou https://t.me/c/..."
                value={channel}
                onChange={(event) => setChannel(event.target.value)}
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm focus:border-neon/60"
              />
            </div>
            <div>
              <label htmlFor="telegram-folder" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                Sous-dossier du cerveau
              </label>
              <input
                id="telegram-folder"
                type="text"
                autoComplete="off"
                placeholder="03_Telegram"
                value={folder}
                onChange={(event) => setFolder(event.target.value)}
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2 font-mono text-sm focus:border-neon/60"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="telegram-auto-sync" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                Synchronisation automatique
              </label>
              <select
                id="telegram-auto-sync"
                value={autoSync}
                onChange={(event) => setAutoSync(event.target.value as TelegramAutoSyncMode)}
                className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm focus:border-neon/60"
              >
                <option value="off">Désactivée</option>
                <option value="startup">Au démarrage de NEXUS</option>
                <option value="interval">À intervalle régulier</option>
              </select>
            </div>
            {autoSync === 'interval' ? (
              <div>
                <label htmlFor="telegram-auto-interval" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                  Intervalle (minutes)
                </label>
                <input
                  id="telegram-auto-interval"
                  type="number"
                  min={5}
                  max={1440}
                  step={5}
                  value={autoSyncInterval}
                  onChange={(event) => setAutoSyncInterval(event.target.value)}
                  className="w-full rounded-xl border border-line bg-panel-2 px-3 py-2 font-mono text-sm focus:border-neon/60"
                />
              </div>
            ) : null}
          </div>
          <p className="text-xs text-ink-dim">
            La synchronisation automatique garde les mêmes filtres et la limite du cerveau. Elle ne
            s’exécute que si le cerveau Obsidian est actif et le compte connecté (5 à 1440 minutes).
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void saveSettings()}
              disabled={busy !== ''}
              className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              {busy === 'save' ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              Enregistrer les réglages Telegram
            </button>
            <button
              type="button"
              onClick={() => void sync()}
              disabled={busy !== '' || !brainEnabled || !status?.channel}
              className="inline-flex items-center gap-2 rounded-xl bg-neon px-3 py-2 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-40"
            >
              {busy === 'sync' ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              Synchroniser Telegram
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              disabled={busy !== ''}
              className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink-dim transition hover:text-ink disabled:opacity-40"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" /> Se déconnecter de Telegram
            </button>
          </div>
          {!brainEnabled ? (
            <p className="text-xs text-amber-200">
              Activez d’abord le cerveau Obsidian pour synchroniser.
            </p>
          ) : null}
          {!status?.channel ? (
            <p className="text-xs text-ink-dim">
              Enregistrez d’abord le canal Telegram à lire.
            </p>
          ) : null}
          {lastResult ? (
            <div className="rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs text-ink-dim">
              <p>
                {lastResult.downloaded} fichier(s) téléchargé(s), {lastResult.skipped} ignoré(s),{' '}
                {formatBytes(lastResult.bytes)} écrits dans {lastResult.folder}/.
              </p>
              {lastResult.warnings.length > 0 ? (
                <ul className="mt-1 list-disc pl-4">
                  {lastResult.warnings.slice(0, 5).map((warning, index) => (
                    <li key={`${index}-${warning}`}>{warning}</li>
                  ))}
                </ul>
              ) : null}
              {lastResult.failed.length > 0 ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                  <span>En échec : {lastResult.failed.map((file) => file.name).join(', ')}</span>
                  <button
                    type="button"
                    onClick={() => void ignoreFailed()}
                    disabled={busy !== ''}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-2.5 py-1 text-xs font-semibold text-ink transition hover:bg-void disabled:opacity-40"
                  >
                    {busy === 'ignore' ? (
                      <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : null}
                    Ignorer définitivement
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
