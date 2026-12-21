import { useCallback, useEffect, useState } from 'react';
import { FileBadge, Search } from 'lucide-react';
import { useToast } from '../toast-context';
import { api, errorMessage } from '../../lib/ipc';
import { formatDate } from '../../lib/constants';
import type { DesignPassportList } from '../../lib/types';

const EMPTY_FORM = {
  name: '',
  version: '1.0.0',
  owner: '',
  maturity: 'brouillon',
  canvas: '',
  renderer: 'non vérifié',
  license: '',
  storage: 'artifact',
  model: '',
  decisions: '',
  limits: '',
  proofs: '',
};

const MATURITIES = ['brouillon', 'structuré', 'vérifié', 'archivé'];

export default function DesignPassportsPanel() {
  const { push } = useToast();
  const [data, setData] = useState<DesignPassportList | null>(null);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async (search = '') => {
    try {
      setData(await api.design.passportsList({ query: search }));
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  }, [push]);

  useEffect(() => {
    let alive = true;
    api.design.passportsList({})
      .then((next) => {
        if (alive) setData(next);
      })
      .catch((err: unknown) => {
        if (alive) push(errorMessage(err), 'error');
      });
    return () => {
      alive = false;
    };
  }, [push]);

  const save = async () => {
    setBusy('save');
    try {
      const saved = await api.design.passportsSave({ ...form });
      setMessage(`Passeport enregistré : ${saved.name} (${saved.version}).`);
      push('Passeport Design DNA enregistré.', 'success');
      setForm((current) => ({
        ...EMPTY_FORM,
        version: current.version,
        renderer: current.renderer,
        storage: current.storage,
      }));
      await load(query);
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const search = async () => {
    setBusy('search');
    try {
      await load(query);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-ink">
        <FileBadge className="h-4 w-4 text-neon" aria-hidden="true" /> Passeports de modèles Design DNA ({data?.total ?? 0})
      </div>
      <p className="mt-2 text-xs text-ink-dim">
        Retrouvez un modèle, ses décisions, ses limites et ses preuves. Stockage dans les artefacts chiffrés existants ou, sur demande, dans une note du cerveau Obsidian. Aucun nouvel outil agent, aucune opération automatique.
      </p>

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-xs text-ink-dim">Rechercher un passeport
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="modèle, décision, limite, preuve…"
            aria-label="Rechercher un passeport"
            className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink"
          />
        </label>
        <button
          type="button"
          onClick={() => void search()}
          disabled={Boolean(busy)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs text-ink hover:bg-panel-2 disabled:opacity-40"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" /> Rechercher
        </button>
      </div>
      {message && <p role="status" className="mt-2 text-xs text-neon">{message}</p>}

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-2 rounded-lg border border-line p-3">
          <p className="text-xs font-semibold text-ink">Nouveau passeport</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="min-w-0 text-xs text-ink-dim">Nom du modèle
              <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} aria-label="Nom du modèle Design DNA" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Version
              <input value={form.version} onChange={(event) => setForm({ ...form, version: event.target.value })} aria-label="Version du modèle" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Propriétaire
              <input value={form.owner} onChange={(event) => setForm({ ...form, owner: event.target.value })} aria-label="Propriétaire du modèle" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Maturité
              <select value={form.maturity} onChange={(event) => setForm({ ...form, maturity: event.target.value })} aria-label="Maturité du modèle" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink">
                {MATURITIES.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Canvas et support
              <input value={form.canvas} onChange={(event) => setForm({ ...form, canvas: event.target.value })} placeholder="1920 × 1080, affiche A3…" aria-label="Canvas du modèle" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Rendu épinglé
              <input value={form.renderer} onChange={(event) => setForm({ ...form, renderer: event.target.value })} placeholder="Chromium 159, Polices…" aria-label="Rendu épinglé" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Licence
              <input value={form.license} onChange={(event) => setForm({ ...form, license: event.target.value })} placeholder="MIT, CC BY 4.0…" aria-label="Licence du modèle" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Stockage
              <select value={form.storage} onChange={(event) => setForm({ ...form, storage: event.target.value })} aria-label="Stockage du passeport" className="mt-1 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-2 py-1.5 text-sm text-ink">
                <option value="artifact">Artefact chiffré NEXUS-01</option>
                <option value="obsidian">Note Obsidian</option>
              </select>
            </label>
          </div>
          <label className="block min-w-0 text-xs text-ink-dim">Modèle et contraintes (optionnel)
            <textarea value={form.model} onChange={(event) => setForm({ ...form, model: event.target.value })} aria-label="Modèle Design DNA" className="mt-1 h-16 w-full min-w-0 rounded-lg border border-line bg-panel-2 p-2 text-sm text-ink" />
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="min-w-0 text-xs text-ink-dim">Décisions (une par ligne)
              <textarea value={form.decisions} onChange={(event) => setForm({ ...form, decisions: event.target.value })} aria-label="Décisions Design DNA" className="mt-1 h-20 w-full min-w-0 rounded-lg border border-line bg-panel-2 p-2 text-xs text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Limites (une par ligne)
              <textarea value={form.limits} onChange={(event) => setForm({ ...form, limits: event.target.value })} aria-label="Limites Design DNA" className="mt-1 h-20 w-full min-w-0 rounded-lg border border-line bg-panel-2 p-2 text-xs text-ink" />
            </label>
            <label className="min-w-0 text-xs text-ink-dim">Preuves (une par ligne)
              <textarea value={form.proofs} onChange={(event) => setForm({ ...form, proofs: event.target.value })} aria-label="Preuves Design DNA" className="mt-1 h-20 w-full min-w-0 rounded-lg border border-line bg-panel-2 p-2 text-xs text-ink" />
            </label>
          </div>
          <button
            type="button"
            onClick={() => void save()}
            disabled={Boolean(busy) || !form.name.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neon/50 bg-neon/10 px-3 py-1.5 text-xs font-semibold text-neon disabled:opacity-40"
          >
            Enregistrer le passeport
          </button>
        </div>

        <div className="min-w-0 space-y-2">
          {data?.items?.length ? data.items.map((item) => (
            <article key={item.id} className="rounded-lg border border-line bg-panel-2 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-ink">{item.name} <span className="font-normal text-ink-dim">v{item.version}</span></p>
                <span className="rounded border border-line px-2 py-0.5 text-[11px] text-ink-dim">
                  {item.storage === 'obsidian' ? 'Note Obsidian' : 'Artefact chiffré'} · {item.maturity}
                </span>
              </div>
              <p className="mt-1 text-ink-dim">
                {item.canvas ? `Canvas : ${item.canvas}. ` : ''}{item.renderer ? `Rendu : ${item.renderer}. ` : ''}
                {item.owner ? `Propriétaire : ${item.owner}. ` : ''}{item.license ? `Licence : ${item.license}.` : ''}
              </p>
              {item.notePath && <p className="mt-1 break-all font-mono text-[10px] text-ink-dim">Note : {item.notePath}</p>}
              {item.model && <p className="mt-1 whitespace-pre-wrap text-ink-dim">{item.model}</p>}
              {item.decisions.length > 0 && (
                <div className="mt-2">
                  <p className="font-semibold text-ink">Décisions</p>
                  <ul className="list-disc pl-4 text-ink-dim">{item.decisions.map((row, index) => <li key={`d-${index}`}>{row}</li>)}</ul>
                </div>
              )}
              {item.limits.length > 0 && (
                <div className="mt-2">
                  <p className="font-semibold text-ink">Limites</p>
                  <ul className="list-disc pl-4 text-ink-dim">{item.limits.map((row, index) => <li key={`l-${index}`}>{row}</li>)}</ul>
                </div>
              )}
              {item.proofs.length > 0 && (
                <div className="mt-2">
                  <p className="font-semibold text-ink">Preuves</p>
                  <ul className="list-disc pl-4 text-ink-dim">{item.proofs.map((row, index) => <li key={`p-${index}`}>{row}</li>)}</ul>
                </div>
              )}
              <p className="mt-2 font-mono text-[10px] text-ink-dim">{formatDate(item.createdAt)} · {item.id}</p>
            </article>
          )) : (
            <p className="text-sm text-ink-dim">Aucun passeport enregistré.</p>
          )}
        </div>
      </div>
    </div>
  );
}
