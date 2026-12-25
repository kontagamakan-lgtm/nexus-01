import { useEffect, useState } from 'react';
import { KeyRound, ListChecks, LoaderCircle, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import type { InfisicalStatus } from '../lib/types';

const inputClass =
  'w-full rounded-xl border border-line bg-panel-2 px-3 py-2.5 text-sm focus:border-neon/60 disabled:opacity-50';

export default function InfisicalPanel() {
  const { push } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [listing, setListing] = useState(false);
  const [status, setStatus] = useState<InfisicalStatus | null>(null);
  const [mode, setMode] = useState<'cli' | 'api'>('cli');
  const [cliPath, setCliPath] = useState('infisical');
  const [apiUrl, setApiUrl] = useState('https://app.infisical.com');
  const [projectId, setProjectId] = useState('');
  const [environment, setEnvironment] = useState('dev');
  const [secretPath, setSecretPath] = useState('/');
  const [recursive, setRecursive] = useState(false);
  const [targetModel, setTargetModel] = useState('');
  const [selectedSecrets, setSelectedSecrets] = useState<string[]>([]);
  const [namesInput, setNamesInput] = useState('');
  const [availableNames, setAvailableNames] = useState<string[]>([]);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [clearClientId, setClearClientId] = useState(false);
  const [clearClientSecret, setClearClientSecret] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const applyStatus = (next: InfisicalStatus | null | undefined) => {
    if (!next || typeof next !== 'object') return;
    setStatus(next);
    setMode(next.mode === 'api' ? 'api' : 'cli');
    setCliPath(next.cliPath || 'infisical');
    setApiUrl(next.apiUrl || 'https://app.infisical.com');
    setProjectId(next.projectId || '');
    setEnvironment(next.environment || 'dev');
    setSecretPath(next.secretPath || '/');
    setRecursive(next.recursive === true);
    setTargetModel(next.targetModel || '');
    setSelectedSecrets(Array.isArray(next.selectedSecrets) ? next.selectedSecrets : []);
    setNamesInput((Array.isArray(next.selectedSecrets) ? next.selectedSecrets : []).join(', '));
    setClientId('');
    setClientSecret('');
    setClearClientId(false);
    setClearClientSecret(false);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const current = await api.infisical.status();
        if (!alive) return;
        applyStatus(current);
        setError(null);
      } catch (err) {
        if (alive) setError(errorMessage(err));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const selectedFromInput = (): string[] => {
    const seen = new Set<string>();
    const rows: string[] = [];
    for (const part of namesInput.split(/[\s,;]+/)) {
      const name = part.trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      rows.push(name);
    }
    return rows;
  };

  const toggleName = (name: string) => {
    setSelectedSecrets((current) => {
      const next = current.includes(name) ? current.filter((row) => row !== name) : [...current, name];
      setNamesInput(next.join(', '));
      return next;
    });
  };

  const listNames = async () => {
    setListing(true);
    setError(null);
    setNotice('');
    try {
      const result = await api.infisical.names({ mode, projectId, environment, secretPath, recursive });
      const names = Array.isArray(result?.names) ? result.names : [];
      setAvailableNames(names);
      setNotice(`${result?.count ?? names.length} nom(s) de secret listé(s). Aucune valeur n’est affichée.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setListing(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setNotice('');
    try {
      const next = await api.infisical.save({
        mode,
        cliPath,
        apiUrl,
        projectId,
        environment,
        secretPath,
        recursive,
        targetModel,
        selectedSecrets: selectedFromInput(),
        ...(clientId.trim() ? { clientId: clientId.trim() } : {}),
        ...(clientSecret.trim() ? { clientSecret: clientSecret.trim() } : {}),
        ...(clearClientId ? { clearClientId: true } : {}),
        ...(clearClientSecret ? { clearClientSecret: true } : {}),
      });
      applyStatus(next);
      push('Configuration Infisical enregistrée dans l’artefact scellé.', 'success');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-40 animate-pulse rounded-2xl border border-line bg-panel" aria-hidden="true" />;
  }

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <KeyRound className="h-4 w-4 text-neon" aria-hidden="true" /> Infisical (synchronisation manuelle)
      </h2>
      <p className="mb-4 text-sm text-ink-dim">
        Infisical devient la source de gestion ; NEXUS-01 conserve sa rotation existante sur 429/401.
        La configuration est enregistrée dans l’artefact scellé <code className="font-mono">infisical.json</code>,
        jamais dans les réglages, et la synchronisation n’écrit que dans le pool de clés du modèle ciblé
        (ni clé principale, ni fournisseurs, ni serveurs MCP, ni coffre). Seuls des compteurs et des indices
        masqués sont affichés.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="infisical-mode" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Méthode de lecture
          </label>
          <select
            id="infisical-mode"
            value={mode}
            onChange={(event) => setMode(event.target.value === 'api' ? 'api' : 'cli')}
            disabled={saving}
            className={inputClass}
          >
            <option value="cli">Mode simple : CLI déjà connectée (export JSON)</option>
            <option value="api">Mode avancé : API v4 + identité machine Universal Auth</option>
          </select>
        </div>
        <div>
          <label htmlFor="infisical-project" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Projet Infisical
          </label>
          <input
            id="infisical-project"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            disabled={saving}
            placeholder="identifiant du projet"
            className={`${inputClass} font-mono text-xs`}
          />
        </div>
        <div>
          <label htmlFor="infisical-env" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Environnement
          </label>
          <input
            id="infisical-env"
            value={environment}
            onChange={(event) => setEnvironment(event.target.value)}
            disabled={saving}
            placeholder="dev"
            className={`${inputClass} font-mono text-xs`}
          />
        </div>
        <div>
          <label htmlFor="infisical-path" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Dossier (secret path)
          </label>
          <input
            id="infisical-path"
            value={secretPath}
            onChange={(event) => setSecretPath(event.target.value)}
            disabled={saving}
            placeholder="/"
            className={`${inputClass} font-mono text-xs`}
          />
        </div>

        {mode === 'cli' ? (
          <div className="sm:col-span-2">
            <label htmlFor="infisical-cli" className="mb-1.5 block text-xs font-semibold text-ink-dim">
              Chemin ou nom de la CLI Infisical
            </label>
            <input
              id="infisical-cli"
              value={cliPath}
              onChange={(event) => setCliPath(event.target.value)}
              disabled={saving}
              placeholder="infisical"
              className={`${inputClass} font-mono text-xs`}
            />
            <p className="mt-1 text-xs text-ink-dim">
              Commande utilisée : <code className="font-mono">secrets-manager secrets export --format=json</code>{' '}
              avec le projet, l’environnement et le dossier. La CLI doit déjà être connectée.
            </p>
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="infisical-url" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                Adresse Infisical
              </label>
              <input
                id="infisical-url"
                value={apiUrl}
                onChange={(event) => setApiUrl(event.target.value)}
                disabled={saving}
                placeholder="https://app.infisical.com"
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
            <div>
              <label htmlFor="infisical-client-id" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                Identifiant client Universal Auth
              </label>
              <input
                id="infisical-client-id"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                disabled={saving || clearClientId}
                placeholder={status?.hasClientId ? `Enregistré ${status.clientIdHint} (laisser vide pour garder)` : 'identifiant machine'}
                autoComplete="off"
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
            <div>
              <label htmlFor="infisical-client-secret" className="mb-1.5 block text-xs font-semibold text-ink-dim">
                Secret client Universal Auth
              </label>
              <input
                id="infisical-client-secret"
                type="password"
                value={clientSecret}
                onChange={(event) => setClientSecret(event.target.value)}
                disabled={saving || clearClientSecret}
                placeholder={status?.hasClientSecret ? `Enregistré ${status.clientSecretHint} (laisser vide pour garder)` : 'secret client'}
                autoComplete="off"
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
            <div className="flex flex-wrap items-end gap-3 text-xs text-ink-dim">
              {status?.hasClientId && (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={clearClientId} onChange={(event) => setClearClientId(event.target.checked)} className="h-3.5 w-3.5 accent-rose-400" />
                  Effacer l’identifiant enregistré
                </label>
              )}
              {status?.hasClientSecret && (
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={clearClientSecret} onChange={(event) => setClearClientSecret(event.target.checked)} className="h-3.5 w-3.5 accent-rose-400" />
                  Effacer le secret enregistré
                </label>
              )}
            </div>
          </>
        )}

        <div>
          <label htmlFor="infisical-target" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Modèle cible par défaut (pool de clés)
          </label>
          <input
            id="infisical-target"
            value={targetModel}
            onChange={(event) => setTargetModel(event.target.value)}
            disabled={saving}
            placeholder="identifiant api_model"
            className={`${inputClass} font-mono text-xs`}
          />
        </div>
        <label className="flex items-end gap-2 pb-2 text-xs text-ink-dim">
          <input type="checkbox" checked={recursive} onChange={(event) => setRecursive(event.target.checked)} disabled={saving} className="h-4 w-4 accent-cyan-400" />
          Inclure les sous-dossiers (récursif)
        </label>

        <div className="sm:col-span-2">
          <label htmlFor="infisical-secrets" className="mb-1.5 block text-xs font-semibold text-ink-dim">
            Noms de secrets à synchroniser (séparés par des virgules ; vide = tous les secrets lisibles)
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="infisical-secrets"
              value={namesInput}
              onChange={(event) => {
                setNamesInput(event.target.value);
                setSelectedSecrets(event.target.value.split(/[\s,;]+/).map((row) => row.trim()).filter(Boolean));
              }}
              disabled={saving}
              placeholder="CLE_API_A, CLE_API_B"
              className={`${inputClass} min-w-0 flex-1 font-mono text-xs`}
            />
            <button
              type="button"
              onClick={() => void listNames()}
              disabled={listing || saving}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-ink transition hover:bg-panel-2 disabled:opacity-40"
            >
              {listing ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ListChecks className="h-4 w-4" aria-hidden="true" />}
              Lister les noms
            </button>
          </div>
          {availableNames.length > 0 && (
            <div className="mt-2 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-line bg-panel-2 p-2">
              {availableNames.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggleName(name)}
                  aria-pressed={selectedSecrets.includes(name)}
                  className={`rounded-md border px-2 py-1 font-mono text-[11px] transition ${
                    selectedSecrets.includes(name)
                      ? 'border-neon/60 bg-neon/10 text-neon'
                      : 'border-line text-ink-dim hover:bg-panel'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          <p className="mt-1 text-xs text-ink-dim">
            {selectedSecrets.length > 0 ? `${selectedSecrets.length} secret(s) sélectionné(s).` : 'Aucun nom sélectionné : tous les secrets récupérés seront ajoutés.'}{' '}
            Aucune valeur de secret n’est affichée ni journalisée.
          </p>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-3 flex items-start gap-2 rounded-lg border border-neon/30 bg-neon/5 px-3 py-2 text-xs text-neon">
          <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {notice}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-xs text-ink-dim">
          {status?.configured ? `Artefact scellé présent (${status.artifact}).` : 'Aucune configuration Infisical enregistrée.'}
          {' '}Mode {status?.mode === 'api' ? 'API v4' : 'CLI'}.
        </p>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-neon px-4 py-2.5 text-sm font-semibold text-void transition hover:brightness-110 disabled:opacity-50"
        >
          {saving ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
          {saving ? 'Enregistrement…' : 'Enregistrer Infisical'}
        </button>
      </div>
    </section>
  );
}
