import { useCallback, useEffect, useState } from 'react';
import { ClipboardCopy, KeyRound, LoaderCircle, Lock, LockOpen, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../Modal';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { VaultEntry, VaultStatus } from '../../lib/types';

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm outline-none focus:border-neon/60';
}

interface AuditRow {
  ts: string;
  action: string;
  details: Record<string, unknown>;
}

export default function VaultPanel() {
  const { push } = useToast();
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [password, setPassword] = useState('');
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [totpCodes, setTotpCodes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VaultEntry | null>(null);

  const [service, setService] = useState('');
  const [username, setUsername] = useState('');
  const [secret, setSecret] = useState('');
  const [url, setUrl] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [notes, setNotes] = useState('');

  const refresh = useCallback(async () => {
    try {
      const next = await api.vault.status();
      setStatus(next);
      if (next.unlocked) setEntries(await api.vault.list());
      else {
        setEntries([]);
        setRevealed({});
        setTotpCodes({});
      }
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const unlockOrCreate = async () => {
    if (password.length < 8) {
      push('Le mot de passe du coffre doit contenir au moins 8 caractères.', 'error');
      return;
    }
    setBusy('auth');
    try {
      if (status?.exists) await api.vault.unlock(password);
      else await api.vault.create(password);
      setPassword('');
      await refresh();
      push(status?.exists ? 'Coffre déverrouillé.' : 'Coffre créé et déverrouillé.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const lock = async () => {
    setBusy('lock');
    try {
      await api.vault.lock();
      setRevealed({});
      setTotpCodes({});
      await refresh();
      push('Coffre verrouillé.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const generate = async () => {
    try {
      const result = await api.vault.generate(20);
      setSecret(result.password);
      push('Mot de passe généré dans le champ.', 'info');
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const add = async () => {
    if (!service.trim()) {
      push('Le service est obligatoire.', 'error');
      return;
    }
    setBusy('add');
    try {
      await api.vault.add({ service: service.trim(), username, password: secret, url, totpSecret, notes });
      setService('');
      setUsername('');
      setSecret('');
      setUrl('');
      setTotpSecret('');
      setNotes('');
      await refresh();
      push('Identifiant ajouté au coffre.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const reveal = async (entry: VaultEntry) => {
    if (revealed[entry.id]) {
      setRevealed((rows) => {
        const next = { ...rows };
        delete next[entry.id];
        return next;
      });
      return;
    }
    try {
      const result = await api.vault.reveal(entry.id);
      setRevealed((rows) => ({ ...rows, [entry.id]: result.password }));
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const showTotp = async (entry: VaultEntry) => {
    try {
      const result = await api.vault.totp(entry.id);
      setTotpCodes((rows) => ({ ...rows, [entry.id]: `${result.code} (${result.expiresIn} s)` }));
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      push('Copié dans le presse-papiers.', 'success');
    } catch {
      push('Copie impossible.', 'error');
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    const entry = deleteTarget;
    setBusy(`del-${entry.id}`);
    try {
      await api.vault.remove(entry.id);
      setDeleteTarget(null);
      await refresh();
      push('Identifiant supprimé.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const backupVault = async () => {
    try {
      const result = await api.vault.backup();
      push(`Copie du coffre créée : ${result.file}`, 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const loadAudit = async () => {
    try {
      setAudit(await api.vault.audit());
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4 text-neon" aria-hidden="true" /> Coffre d’identifiants
          </h2>
          {status && (
            <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] ${status.unlocked ? 'border-neon-lime/40 text-neon-lime' : 'border-line text-ink-dim'}`}>
              {status.unlocked ? <LockOpen className="h-3.5 w-3.5" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
              {status.unlocked ? `Déverrouillé (${status.entries})` : status.exists ? 'Verrouillé' : 'Aucun coffre'}
            </span>
          )}
        </div>
        <p className="mb-3 text-sm text-ink-dim">
          Chiffrement AES-256-GCM avec dérivation scrypt. Le mot de passe du coffre n’est jamais
          enregistré. Les actions sont inscrites dans un journal d’audit.
        </p>
        {!status?.unlocked ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label htmlFor="vault-pass" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                {status?.exists ? 'Mot de passe du coffre' : 'Créer un mot de passe (8 caractères minimum)'}
              </label>
              <input id="vault-pass" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" className={inputClass()} />
            </div>
            <button
              type="button"
              onClick={() => void unlockOrCreate()}
              disabled={busy === 'auth'}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
            >
              {busy === 'auth' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              {status?.exists ? 'Déverrouiller' : 'Créer le coffre'}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void lock()} disabled={busy === 'lock'} className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-50">
              <Lock className="h-4 w-4" aria-hidden="true" /> Verrouiller
            </button>
            <button type="button" onClick={() => void backupVault()} className="rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2">
              Sauvegarder le coffre
            </button>
            <button type="button" onClick={() => void loadAudit()} className="rounded-lg border border-line px-3 py-2 text-sm text-ink-dim transition hover:text-ink">
              Journal du coffre
            </button>
          </div>
        )}
        {status?.lockedUntil && (
          <p className="mt-2 text-xs text-rose-200">Trop d’essais : coffre verrouillé jusqu’à {formatDate(status.lockedUntil)}.</p>
        )}
        {status && <p className="mt-3 break-all font-mono text-[11px] text-ink-dim">{status.file}</p>}
      </section>

      {status?.unlocked && (
        <>
          <section className="rounded-2xl border border-line bg-panel p-5">
            <h2 className="mb-3 text-sm font-semibold">Ajouter un identifiant</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="vault-service" className="mb-1.5 block text-xs font-semibold text-ink-dim">Service</label>
                <input id="vault-service" value={service} onChange={(event) => setService(event.target.value)} placeholder="Banque, messagerie…" className={inputClass()} />
              </div>
              <div>
                <label htmlFor="vault-user" className="mb-1.5 block text-xs font-semibold text-ink-dim">Identifiant</label>
                <input id="vault-user" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="off" className={inputClass()} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="vault-secret" className="mb-1.5 block text-xs font-semibold text-ink-dim">Mot de passe ou secret</label>
                <div className="flex gap-2">
                  <input id="vault-secret" type="password" value={secret} onChange={(event) => setSecret(event.target.value)} autoComplete="new-password" className={`${inputClass()} min-w-0 flex-1 font-mono`} />
                  <button type="button" onClick={() => void generate()} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink transition hover:bg-panel-2">
                    Générer
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="vault-url" className="mb-1.5 block text-xs font-semibold text-ink-dim">Adresse (facultatif)</label>
                <input id="vault-url" value={url} onChange={(event) => setUrl(event.target.value)} className={inputClass()} />
              </div>
              <div>
                <label htmlFor="vault-totp" className="mb-1.5 block text-xs font-semibold text-ink-dim">Secret TOTP Base32 (facultatif)</label>
                <input id="vault-totp" value={totpSecret} onChange={(event) => setTotpSecret(event.target.value)} className={`${inputClass()} font-mono text-xs`} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="vault-notes" className="mb-1.5 block text-xs font-semibold text-ink-dim">Notes</label>
                <input id="vault-notes" value={notes} onChange={(event) => setNotes(event.target.value)} className={inputClass()} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => void add()}
              disabled={busy === 'add'}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
            >
              {busy === 'add' ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
              Ajouter au coffre
            </button>
          </section>

          <section className="rounded-2xl border border-line bg-panel p-5">
            <h2 className="mb-3 text-sm font-semibold">Identifiants ({entries.length})</h2>
            {entries.length === 0 ? (
              <p className="text-sm text-ink-dim">Le coffre est vide.</p>
            ) : (
              <ul className="space-y-2">
                {entries.map((entry) => (
                  <li key={entry.id} className="rounded-xl border border-line bg-panel-2 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{entry.service}</p>
                        <p className="font-mono text-xs text-ink-dim">{entry.username || '(sans identifiant)'}{entry.url ? ` · ${entry.url}` : ''}</p>
                        {revealed[entry.id] !== undefined && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <code className="rounded bg-void px-2 py-1 font-mono text-xs text-amber-200">{revealed[entry.id] || '(vide)'}</code>
                            <button type="button" onClick={() => void copy(revealed[entry.id])} className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs text-ink">
                              <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" /> Copier
                            </button>
                          </div>
                        )}
                        {totpCodes[entry.id] && <p className="mt-1 font-mono text-xs text-neon">{totpCodes[entry.id]}</p>}
                        {entry.notes && <p className="mt-1 text-xs text-ink-dim">{entry.notes}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => void reveal(entry)} disabled={!entry.hasPassword} className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink transition hover:bg-panel disabled:opacity-40">
                          {revealed[entry.id] !== undefined ? 'Masquer' : 'Révéler'}
                        </button>
                        {entry.totpEnabled && (
                          <button type="button" onClick={() => void showTotp(entry)} className="rounded-lg border border-neon/40 px-2.5 py-1.5 text-xs text-neon transition hover:bg-neon/10">
                            Code TOTP
                          </button>
                        )}
                        <button type="button" onClick={() => setDeleteTarget(entry)} disabled={busy === `del-${entry.id}`} className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-xs text-rose-200 transition hover:bg-rose-500/10 disabled:opacity-40">
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Supprimer
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Supprimer cet identifiant ?"
        message={`« ${deleteTarget?.service ?? ''} » sera retiré du coffre. Cette action est définitive.`}
        confirmLabel="Supprimer"
        busy={Boolean(deleteTarget) && busy === `del-${deleteTarget?.id}`}
        onConfirm={() => void remove()}
        onCancel={() => {
          if (!busy.startsWith('del-')) setDeleteTarget(null);
        }}
      />

      {audit && (
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="mb-2 text-sm font-semibold">Journal du coffre</h2>
          {audit.length === 0 ? (
            <p className="text-sm text-ink-dim">Aucune action enregistrée.</p>
          ) : (
            <ul className="max-h-60 space-y-1 overflow-auto font-mono text-[11px] text-ink-dim">
              {audit.slice().reverse().map((row, index) => (
                <li key={`${row.ts}-${index}`}>
                  {formatDate(row.ts)} · {row.action} · {JSON.stringify(row.details)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
