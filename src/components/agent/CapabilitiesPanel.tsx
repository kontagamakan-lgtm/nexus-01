import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Cable,
  Check,
  FileCheck2,
  History,
  LoaderCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../Modal';
import SiteNotesPanel from './SiteNotesPanel';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type {
  CommandDetail,
  CommandSummary,
  HookRow,
  InstructionsStatus,
  NamedConnection,
  ProviderView,
  SkillDetail,
  SkillSummary,
  SnapshotPreview,
  SnapshotSummary,
} from '../../lib/types';

function inputClass(): string {
  return 'w-full rounded-xl border border-line bg-panel-2 px-3 py-2 text-sm focus:border-neon/60';
}

function badge(status: string): string {
  return status === 'active'
    ? 'rounded-md border border-neon-lime/40 px-1.5 py-0.5 font-mono text-[10px] text-neon-lime'
    : 'rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-dim';
}

function SectionTitle({ icon: Icon, title, note }: { icon: typeof BookOpen; title: string; note: string }) {
  return (
    <div className="mb-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="h-4 w-4 text-neon" aria-hidden="true" /> {title}
      </h2>
      <p className="mt-1 text-xs text-ink-dim">{note}</p>
    </div>
  );
}

export default function CapabilitiesPanel() {
  const { push } = useToast();
  const [busy, setBusy] = useState('');
  const [skills, setSkills] = useState<SkillSummary[]>([]);
  const [skillDetail, setSkillDetail] = useState<SkillDetail | null>(null);
  const [skillForm, setSkillForm] = useState({ title: '', name: '', description: '', body: '' });
  const [commands, setCommands] = useState<CommandSummary[]>([]);
  const [commandPreview, setCommandPreview] = useState<CommandDetail | null>(null);
  const [commandForm, setCommandForm] = useState({ name: '', description: '', template: '' });
  const [instructions, setInstructions] = useState<InstructionsStatus | null>(null);
  const [snapshots, setSnapshots] = useState<SnapshotSummary[]>([]);
  const [snapshotPreview, setSnapshotPreview] = useState<SnapshotPreview | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<SnapshotSummary | null>(null);
  const [versionRestore, setVersionRestore] = useState<{ kind: 'skill' | 'command'; id: string; version: number; label: string } | null>(null);
  const [connections, setConnections] = useState<NamedConnection[]>([]);
  const [providers, setProviders] = useState<ProviderView[]>([]);
  const [connectionForm, setConnectionForm] = useState({ name: '', providerId: '', model: '', maxSteps: '8', temperature: '0.2' });
  const [hooks, setHooks] = useState<HookRow[]>([]);
  const [hookDelays, setHookDelays] = useState<Record<string, string>>({});
  const [hookOptIn, setHookOptIn] = useState(false);
  const [hookForm, setHookForm] = useState<{ name: string; event: HookRow['event']; command: string; args: string; timeoutMs: string }>({ name: '', event: 'tool_before', command: '', args: '', timeoutMs: '1500' });

  const refresh = useCallback(async () => {
    const [skillRows, commandRows, instructionStatus, snapshotRows, connectionRows, hookRows] = await Promise.all([
      api.skills.list().catch(() => [] as SkillSummary[]),
      api.commands.list().catch(() => [] as CommandSummary[]),
      api.instructions.status().catch(() => null),
      api.snapshots.list().catch(() => [] as SnapshotSummary[]),
      api.connections.list().catch(() => [] as NamedConnection[]),
      api.hooks.list().catch(() => [] as HookRow[]),
    ]);
    setSkills(skillRows);
    setCommands(commandRows);
    setInstructions(instructionStatus);
    setSnapshots(snapshotRows);
    setConnections(connectionRows);
    setHooks(hookRows);
    setHookDelays(Object.fromEntries(hookRows.map((row) => [row.id, String(row.timeoutMs)])));
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh();
      api.settings.get().then((config) => setProviders(Array.isArray(config.providers) ? config.providers : [])).catch(() => undefined);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const run = async (key: string, action: () => Promise<void>, success?: string) => {
    setBusy(key);
    try {
      await action();
      if (success) push(success, 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const readSkill = async (id: string) => {
    setBusy(`read-skill-${id}`);
    try {
      const detail = await api.skills.get(id);
      setSkillDetail(detail);
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const readCommand = async (id: string) => {
    setBusy(`read-command-${id}`);
    try {
      const detail = await api.commands.get(id);
      setCommandPreview(detail);
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const previewSnapshot = async (id: string) => {
    setBusy(`preview-${id}`);
    try {
      setSnapshotPreview(await api.snapshots.preview(id));
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const createSkill = () => run('create-skill', async () => {
    await api.skills.create({
      title: skillForm.title.trim(),
      name: skillForm.name.trim() || undefined,
      description: skillForm.description.trim(),
      body: skillForm.body.trim(),
    });
    setSkillForm({ title: '', name: '', description: '', body: '' });
    await refresh();
  }, 'Compétence enregistrée.');

  const createCommand = () => run('create-command', async () => {
    await api.commands.create({
      name: commandForm.name.trim(),
      description: commandForm.description.trim(),
      template: commandForm.template.trim(),
    });
    setCommandForm({ name: '', description: '', template: '' });
    await refresh();
  }, 'Commande enregistrée.');

  const createConnection = () => run('create-connection', async () => {
    await api.connections.create({
      name: connectionForm.name.trim(),
      providerId: connectionForm.providerId || undefined,
      model: connectionForm.model.trim() || undefined,
      maxSteps: Math.round(Number(connectionForm.maxSteps) || 8),
      temperature: Number(connectionForm.temperature) || 0.2,
    });
    setConnectionForm({ name: '', providerId: '', model: '', maxSteps: '8', temperature: '0.2' });
    await refresh();
  }, 'Connexion enregistrée.');

  const createHook = () => run('create-hook', async () => {
    await api.hooks.create({
      name: hookForm.name.trim(),
      event: hookForm.event,
      command: hookForm.command.trim(),
      args: hookForm.args.split(/\s+/).map((part) => part.trim()).filter(Boolean),
      timeoutMs: Math.round(Number(hookForm.timeoutMs) || 1500),
      enabled: hookOptIn,
    });
    setHookForm({ name: '', event: 'tool_before', command: '', args: '', timeoutMs: '1500' });
    setHookOptIn(false);
    await refresh();
  }, 'Hook enregistré.');

  const restoreSkillVersion = async (id: string, version: number) => {
    await run(`restore-skill-version-${id}-${version}`, async () => {
      await api.skills.restoreVersion(id, version);
      setVersionRestore(null);
      await refresh();
      setSkillDetail(await api.skills.get(id));
    }, `Version ${version} de la compétence restaurée.`);
  };

  const restoreCommandVersion = async (id: string, version: number) => {
    await run(`restore-command-version-${id}-${version}`, async () => {
      await api.commands.restoreVersion(id, version);
      setVersionRestore(null);
      await refresh();
      setCommandPreview(await api.commands.get(id));
    }, `Version ${version} de la commande restaurée.`);
  };

  const saveHookDelay = async (row: HookRow) => {
    const timeoutMs = Math.round(Number(hookDelays[row.id]));
    if (!Number.isFinite(timeoutMs) || timeoutMs < 500 || timeoutMs > 10000) {
      push('Le délai du hook doit être entre 500 et 10000 ms.', 'error');
      return;
    }
    await run(`hook-delay-${row.id}`, async () => {
      await api.hooks.update(row.id, { timeoutMs });
      await refresh();
    }, 'Délai du hook enregistré.');
  };

  const restoreSnapshot = async (row: SnapshotSummary) => {
    await run(`restore-snapshot-${row.id}`, async () => {
      const result = await api.snapshots.restore(row.id);
      setRestoreTarget(null);
      setSnapshotPreview(null);
      await refresh();
      push(`Snapshot restauré : ${result.restored} fichier(s) restauré(s), ${result.deleted} supprimé(s).`, 'success');
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-panel p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <SectionTitle icon={BookOpen} title="Compétences" note="Procédures en lecture seule pour l’agent. Aucun script exécutable n’est accepté. Les compétences proposées par auto-évolution attendent votre accord." />
          <button type="button" onClick={() => void refresh()} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-dim transition hover:text-ink">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Actualiser
          </button>
        </div>
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <input aria-label="Titre de la compétence" placeholder="Titre" value={skillForm.title} onChange={(event) => setSkillForm({ ...skillForm, title: event.target.value })} className={inputClass()} />
          <input aria-label="Nom de la compétence" placeholder="nom-court (optionnel)" value={skillForm.name} onChange={(event) => setSkillForm({ ...skillForm, name: event.target.value })} className={inputClass()} />
          <input aria-label="Description de la compétence" placeholder="Description" value={skillForm.description} onChange={(event) => setSkillForm({ ...skillForm, description: event.target.value })} className={`${inputClass()} sm:col-span-2`} />
          <textarea aria-label="Corps de la compétence" placeholder="Procédure en texte, sans script" rows={3} value={skillForm.body} onChange={(event) => setSkillForm({ ...skillForm, body: event.target.value })} className={`${inputClass()} sm:col-span-2`} />
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void createSkill()} disabled={busy !== '' || !skillForm.title.trim() || !skillForm.body.trim()} className="inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon transition hover:bg-neon/20 disabled:opacity-40">
            {busy === 'create-skill' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />} Créer
          </button>
          <button type="button" onClick={() => void run('import-skill', async () => { const out = await api.skills.importFile(); if (!out.canceled) await refresh(); }, 'Compétence importée.')} disabled={busy !== ''} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:opacity-40">
            Importer SKILL.md
          </button>
        </div>
        {skills.length === 0 ? <p className="text-sm text-ink-dim">Aucune compétence enregistrée.</p> : (
          <ul className="space-y-2">
            {skills.map((row) => (
              <li key={row.id} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{row.title} <span className="font-mono text-xs text-ink-dim">({row.name})</span> <span className={badge(row.status)}>{row.status}</span></p>
                    <p className="text-xs text-ink-dim">{row.description}</p>
                    <p className="font-mono text-[10px] text-ink-dim">v{row.version} · {row.source} · lue {row.usage?.reads || 0} fois</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => void readSkill(row.id)} disabled={busy !== ''} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:text-ink">Lire</button>
                    <button type="button" onClick={() => void run(`skill-toggle-${row.id}`, async () => { await (row.status === 'active' ? api.skills.archive(row.id) : api.skills.restore(row.id)); await refresh(); })} disabled={busy !== ''} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:text-ink">{row.status === 'active' ? 'Archiver' : 'Restaurer'}</button>
                  </div>
                </div>
                {skillDetail?.id === row.id && (
                  <div className="mt-2 rounded-lg border border-line bg-panel p-2 text-xs">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="font-semibold">{skillDetail.title}</span>
                      <button type="button" onClick={() => setSkillDetail(null)} aria-label="Fermer le détail" className="text-ink-dim hover:text-ink"><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
                    </div>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-sans text-ink-dim">{skillDetail.body}</pre>
                    <p className="mt-2 font-mono text-[10px] text-ink-dim">Version actuelle : v{skillDetail.version}</p>
                    {skillDetail.versions.length > 0 && (
                      <ul className="mt-1 space-y-1">
                        {skillDetail.versions.map((v) => (
                          <li key={v.version} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-2 py-1">
                            <span className="font-mono text-[10px] text-ink-dim">v{v.version} · {formatDate(v.savedAt)} · {v.status}</span>
                            <button type="button" onClick={() => setVersionRestore({ kind: 'skill', id: row.id, version: v.version, label: `v${v.version} de « ${row.title} »` })} disabled={busy !== ''} className="rounded-md border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/10">Restaurer v{v.version}</button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <SectionTitle icon={Terminal} title="Commandes utilisateur" note="L’agent utilise automatiquement les commandes actives quand la demande correspond. Vous pouvez aussi taper /nom pour en imposer une. $ARGUMENTS et {{prompt}} sont remplacés par votre demande." />
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <input aria-label="Nom de la commande" placeholder="nom (sans /)" value={commandForm.name} onChange={(event) => setCommandForm({ ...commandForm, name: event.target.value })} className={inputClass()} />
          <input aria-label="Description de la commande" placeholder="Description" value={commandForm.description} onChange={(event) => setCommandForm({ ...commandForm, description: event.target.value })} className={inputClass()} />
          <textarea aria-label="Modèle de commande" placeholder="Résume $ARGUMENTS en trois points." rows={2} value={commandForm.template} onChange={(event) => setCommandForm({ ...commandForm, template: event.target.value })} className={`${inputClass()} sm:col-span-2`} />
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void createCommand()} disabled={busy !== '' || !commandForm.name.trim() || !commandForm.template.trim()} className="inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon transition hover:bg-neon/20 disabled:opacity-40">
            {busy === 'create-command' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />} Créer
          </button>
          <button type="button" onClick={() => void run('import-command', async () => { const out = await api.commands.importFile(); if (!out.canceled) await refresh(); }, 'Commande importée.')} disabled={busy !== ''} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:opacity-40">
            Importer un fichier
          </button>
        </div>
        {commands.length === 0 ? <p className="text-sm text-ink-dim">Aucune commande enregistrée.</p> : (
          <ul className="space-y-2">
            {commands.map((row) => (
              <li key={row.id} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">/{row.name} <span className={badge(row.status)}>{row.status}</span></p>
                    <p className="text-xs text-ink-dim">{row.description}</p>
                    <p className="font-mono text-[10px] text-ink-dim">v{row.version} · {row.source}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => void readCommand(row.id)} disabled={busy !== ''} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:text-ink">Voir</button>
                    <button type="button" onClick={() => void run(`command-toggle-${row.id}`, async () => { await (row.status === 'active' ? api.commands.archive(row.id) : api.commands.restore(row.id)); await refresh(); })} disabled={busy !== ''} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:text-ink">{row.status === 'active' ? 'Archiver' : 'Restaurer'}</button>
                    <button type="button" onClick={() => void run(`command-remove-${row.id}`, async () => { await api.commands.remove(row.id); await refresh(); }, 'Commande supprimée.')} disabled={busy !== ''} aria-label={`Supprimer la commande ${row.name}`} className="rounded-lg border border-line px-2 py-1 text-xs text-rose-200 hover:bg-rose-500/10"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                  </div>
                </div>
                {commandPreview?.id === row.id && (
                  <div className="mt-2 rounded-lg border border-line bg-panel p-2 text-xs">
                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap text-ink-dim">{commandPreview.template}</pre>
                    <p className="mt-2 font-mono text-[10px] text-ink-dim">Version actuelle : v{commandPreview.version}</p>
                    {commandPreview.versions.length > 0 && (
                      <ul className="mt-1 space-y-1">
                        {commandPreview.versions.map((v) => (
                          <li key={v.version} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-2 py-1">
                            <span className="font-mono text-[10px] text-ink-dim">v{v.version} · {formatDate(v.savedAt)} · {v.status}</span>
                            <button type="button" onClick={() => setVersionRestore({ kind: 'command', id: row.id, version: v.version, label: `v${v.version} de /${row.name}` })} disabled={busy !== ''} className="rounded-md border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/10">Restaurer v{v.version}</button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <SectionTitle icon={FileCheck2} title="Instructions du dossier (AGENTS.md)" note="Les instructions du dossier autorisé ne sont lues qu’après votre confiance explicite. Elles n’ont aucune autorité sur les règles de sécurité." />
        {instructions ? (
          <div className="rounded-xl border border-line bg-panel-2 p-3 text-sm">
            <p className="break-all font-mono text-xs text-ink-dim">{instructions.fileName || 'AGENTS.md'} · dossier {instructions.allowedRoot || '(aucun)'}</p>
            <p className="mt-1 text-xs text-ink-dim">
              {instructions.fileExists ? `Fichier présent${instructions.trusted ? ` (${instructions.chars} caractères)` : ''}.` : 'Aucun fichier AGENTS.md dans ce dossier.'} Confiance : {instructions.trusted ? 'accordée' : 'non accordée'}.
            </p>
            {instructions.allowedRoot && (
              <div className="mt-2">
                {instructions.trusted ? (
                  <button type="button" onClick={() => void run('untrust', async () => { setInstructions(await api.instructions.untrust()); }, 'Confiance retirée.')} disabled={busy !== ''} className="rounded-lg border border-line px-3 py-1.5 text-xs text-ink-dim hover:text-ink">Retirer la confiance</button>
                ) : (
                  <button type="button" onClick={() => void run('trust', async () => { setInstructions(await api.instructions.trust()); }, 'Confiance accordée pour ce dossier.')} disabled={busy !== ''} className="inline-flex items-center gap-1.5 rounded-lg border border-neon-lime/40 px-3 py-1.5 text-xs font-semibold text-neon-lime hover:bg-neon-lime/10">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Faire confiance à ce dossier
                  </button>
                )}
              </div>
            )}
          </div>
        ) : <p className="text-sm text-ink-dim">État des instructions indisponible.</p>}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <SectionTitle icon={History} title="Snapshots du dossier autorisé" note="Capturés avant la première écriture de l’agent. Chiffrés. Restaurer remet les fichiers dans leur état capturé et supprime ceux créés depuis." />
        {snapshots.length === 0 ? <p className="text-sm text-ink-dim">Aucun snapshot.</p> : (
          <ul className="space-y-2">
            {snapshots.map((row) => (
              <li key={row.id} className="rounded-xl border border-line bg-panel-2 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{row.label || 'Snapshot'} <span className="font-mono text-[10px] text-ink-dim">{row.id}</span></p>
                    <p className="font-mono text-[10px] text-ink-dim">{formatDate(row.createdAt)} · {row.files} fichier(s) · {Math.round((row.bytes || 0) / 1024)} Ko · {row.complete ? 'complet' : 'partiel'}</p>
                    <p className="truncate font-mono text-[10px] text-ink-dim">Exécution {row.runId || '?'} · {row.root}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => void previewSnapshot(row.id)} disabled={busy !== ''} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:text-ink">Aperçu</button>
                    <button type="button" onClick={() => setRestoreTarget(row)} disabled={busy !== ''} className="rounded-lg border border-amber-400/40 px-2 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-400/10">Restaurer</button>
                  </div>
                </div>
                {snapshotPreview?.id === row.id && (
                  <ul className="mt-2 max-h-40 space-y-0.5 overflow-auto rounded-lg border border-line bg-panel p-2 font-mono text-[11px] text-ink-dim">
                    {snapshotPreview.entries.map((entry) => <li key={entry.path}>{entry.path} · {entry.bytes} o</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <SectionTitle icon={Cable} title="Connexions nommées" note="Profils de modèle sans identifiant stocké. La clé vient du fournisseur déjà enregistré. Utilisable dans la tâche agent." />
        <div className="mb-3 grid gap-2 sm:grid-cols-5">
          <input aria-label="Nom de la connexion" placeholder="Nom" value={connectionForm.name} onChange={(event) => setConnectionForm({ ...connectionForm, name: event.target.value })} className={inputClass()} />
          <select aria-label="Fournisseur de la connexion" value={connectionForm.providerId} onChange={(event) => setConnectionForm({ ...connectionForm, providerId: event.target.value })} className={inputClass()}>
            <option value="">Fournisseur principal</option>
            {providers.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
          <input aria-label="Modèle de la connexion" placeholder="Modèle (optionnel)" value={connectionForm.model} onChange={(event) => setConnectionForm({ ...connectionForm, model: event.target.value })} className={inputClass()} />
          <input aria-label="Étapes max de la connexion" type="number" min={1} max={20} value={connectionForm.maxSteps} onChange={(event) => setConnectionForm({ ...connectionForm, maxSteps: event.target.value })} className={inputClass()} />
          <input aria-label="Température de la connexion" type="number" min={0.1} max={1.5} step={0.1} value={connectionForm.temperature} onChange={(event) => setConnectionForm({ ...connectionForm, temperature: event.target.value })} className={inputClass()} />
        </div>
        <button type="button" onClick={() => void createConnection()} disabled={busy !== '' || connectionForm.name.trim().length < 2 || (!connectionForm.providerId && !connectionForm.model.trim())} className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon hover:bg-neon/20 disabled:opacity-40">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Créer la connexion
        </button>
        {connections.length === 0 ? <p className="text-sm text-ink-dim">Aucune connexion nommée.</p> : (
          <ul className="space-y-2">
            {connections.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{row.name} <span className={badge(row.enabled ? 'active' : 'archived')}>{row.enabled ? 'active' : 'désactivée'}</span></p>
                  <p className="font-mono text-[10px] text-ink-dim">{row.providerId || 'principal'} · {row.model || 'modèle du fournisseur'} · {row.maxSteps} étape(s) · température {row.temperature}</p>
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => void run(`connection-toggle-${row.id}`, async () => { await api.connections.update(row.id, { enabled: !row.enabled }); await refresh(); })} disabled={busy !== ''} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:text-ink">{row.enabled ? 'Désactiver' : 'Activer'}</button>
                  <button type="button" onClick={() => void run(`connection-remove-${row.id}`, async () => { await api.connections.remove(row.id); await refresh(); }, 'Connexion supprimée.')} disabled={busy !== ''} aria-label={`Supprimer la connexion ${row.name}`} className="rounded-lg border border-line px-2 py-1 text-xs text-rose-200 hover:bg-rose-500/10"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-panel p-5">
        <SectionTitle icon={Webhook} title="Hooks utilisateur" note="Programmes locaux opt-in, lancés sans shell après un tour et avant/après un outil. Chemin absolu obligatoire, délai maximal 10 000 ms, exécutions journalisées sans secret. Seul un échec de tool_before bloque l’outil. Jamais lus dans un projet, jamais modifiables par l’agent ni l’auto-évolution." />
        <div className="mb-3 grid gap-2 sm:grid-cols-5">
          <input aria-label="Nom du hook" placeholder="Nom" value={hookForm.name} onChange={(event) => setHookForm({ ...hookForm, name: event.target.value })} className={inputClass()} />
          <select aria-label="Événement du hook" value={hookForm.event} onChange={(event) => setHookForm({ ...hookForm, event: event.target.value as HookRow['event'] })} className={inputClass()}>
            <option value="run_start">run_start</option>
            <option value="turn_after">turn_after (après tour)</option>
            <option value="tool_before">tool_before (avant outil)</option>
            <option value="tool_after">tool_after (après outil)</option>
            <option value="run_finish">run_finish</option>
          </select>
          <input aria-label="Chemin absolu du hook" placeholder="C:/outils/hook.exe" value={hookForm.command} onChange={(event) => setHookForm({ ...hookForm, command: event.target.value })} className={`${inputClass()} sm:col-span-2`} />
          <input aria-label="Arguments du hook" placeholder="args séparés par espaces" value={hookForm.args} onChange={(event) => setHookForm({ ...hookForm, args: event.target.value })} className={inputClass()} />
        </div>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void createHook()} disabled={busy !== '' || hookForm.name.trim().length < 2 || !hookForm.command.trim()} className="inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon hover:bg-neon/20 disabled:opacity-40">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Ajouter le hook
          </button>
          <label className="flex items-center gap-1.5 text-xs text-ink-dim">
            <input type="checkbox" checked={hookOptIn} onChange={(event) => setHookOptIn(event.target.checked)} className="h-3.5 w-3.5 accent-neon" />
            Activer ce hook dès sa création
          </label>
        </div>
        {hooks.length === 0 ? <p className="text-sm text-ink-dim">Aucun hook configuré.</p> : (
          <ul className="space-y-2">
            {hooks.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel-2 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{row.name} <span className={badge(row.enabled ? 'active' : 'archived')}>{row.enabled ? 'actif' : 'désactivé'}</span></p>
                  <p className="break-all font-mono text-[10px] text-ink-dim">{row.event} · {row.command} {row.args.join(' ')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="flex items-center gap-1 text-[11px] text-ink-dim">
                    Délai
                    <input
                      aria-label={`Délai du hook ${row.name} en millisecondes`}
                      type="number"
                      min={500}
                      max={10000}
                      step={100}
                      value={hookDelays[row.id] ?? String(row.timeoutMs)}
                      onChange={(event) => setHookDelays({ ...hookDelays, [row.id]: event.target.value })}
                      className="w-20 rounded-lg border border-line bg-panel px-2 py-1 font-mono text-[11px] focus:border-neon/60"
                    />
                    ms
                  </label>
                  <button type="button" onClick={() => void saveHookDelay(row)} disabled={busy !== '' || (hookDelays[row.id] ?? String(row.timeoutMs)) === String(row.timeoutMs)} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:text-ink disabled:opacity-40">Enregistrer</button>
                  <button type="button" onClick={() => void run(`hook-toggle-${row.id}`, async () => { await api.hooks.toggle(row.id, !row.enabled); await refresh(); })} disabled={busy !== ''} className="rounded-lg border border-line px-2 py-1 text-xs text-ink-dim hover:text-ink">{row.enabled ? 'Désactiver' : 'Activer'}</button>
                  <button type="button" onClick={() => void run(`hook-remove-${row.id}`, async () => { await api.hooks.remove(row.id); await refresh(); }, 'Hook supprimé.')} disabled={busy !== ''} aria-label={`Supprimer le hook ${row.name}`} className="rounded-lg border border-line px-2 py-1 text-xs text-rose-200 hover:bg-rose-500/10"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {skillDetail && (
        <p className="flex items-center gap-1.5 text-xs text-neon-lime"><Check className="h-3.5 w-3.5" aria-hidden="true" /> Compétence {skillDetail.name} affichée dans sa fiche.</p>
      )}

      <SiteNotesPanel />

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restaurer ce snapshot ?"
        message={restoreTarget ? `${restoreTarget.label || restoreTarget.id}\n\nLes fichiers du dossier autorisé seront remis dans l’état capturé le ${formatDate(restoreTarget.createdAt)}. Les fichiers créés depuis seront supprimés.` : ''}
        confirmLabel="Restaurer le snapshot"
        busy={Boolean(restoreTarget && busy === `restore-snapshot-${restoreTarget.id}`)}
        onConfirm={() => {
          if (restoreTarget) void restoreSnapshot(restoreTarget);
        }}
        onCancel={() => {
          if (!busy) setRestoreTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(versionRestore)}
        title="Restaurer cette version ?"
        message={versionRestore ? `La version ${versionRestore.label} redeviendra la version active. La version actuelle reste dans l’historique.` : ''}
        confirmLabel="Restaurer la version"
        busy={Boolean(versionRestore && busy === `restore-${versionRestore.kind}-version-${versionRestore.id}-${versionRestore.version}`)}
        onConfirm={() => {
          if (!versionRestore) return;
          if (versionRestore.kind === 'skill') void restoreSkillVersion(versionRestore.id, versionRestore.version);
          else void restoreCommandVersion(versionRestore.id, versionRestore.version);
        }}
        onCancel={() => {
          if (!busy) setVersionRestore(null);
        }}
      />
    </div>
  );
}
