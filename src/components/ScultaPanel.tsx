import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  CircleAlert,
  CircleCheck,
  Copy,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import type { ScultaPrintProfiles, ScultaStatus, SettingsView } from '../lib/types';

const UNITS = [
  { value: 'mm', label: 'Millimètres (mm)' },
  { value: 'cm', label: 'Centimètres (cm)' },
  { value: 'm', label: 'Mètres (m)' },
  { value: 'in', label: 'Pouces (in)' },
  { value: 'ft', label: 'Pieds (ft)' },
  { value: 'um', label: 'Micromètres (um)' },
];

const smallButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';
const inputClass =
  'w-full rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm outline-none focus:border-neon/60 disabled:opacity-50';

export default function ScultaPanel({
  onSettingsUpdated,
}: {
  onSettingsUpdated?: (settings: SettingsView) => void;
}) {
  const { push } = useToast();
  const [status, setStatus] = useState<ScultaStatus | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [printEnabled, setPrintEnabled] = useState(false);
  const [unit, setUnit] = useState('mm');
  const [printer, setPrinter] = useState('');
  const [material, setMaterial] = useState('');
  const [profiles, setProfiles] = useState<ScultaPrintProfiles | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await api.sculta.status();
      setStatus(next);
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [next, config] = await Promise.all([api.sculta.status(), api.settings.get()]);
      setStatus(next);
      setEnabled(config.scultaEnabled === true);
      setPrintEnabled(config.scultaPrintEnabled === true);
      setUnit(config.scultaUnit || 'mm');
      setPrinter(config.scultaPrinter || '');
      setMaterial(config.scultaMaterial || '');
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const initialTimer = window.setTimeout(() => {
      if (alive) void refreshAll();
    }, 0);
    const timer = window.setInterval(() => {
      if (alive) void refreshStatus();
    }, 15000);
    return () => {
      alive = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [refreshAll, refreshStatus]);

  const refresh = async () => {
    if (busy) return;
    setBusy('refresh');
    try {
      await refreshAll();
    } finally {
      setBusy('');
    }
  };

  const saveSettings = async () => {
    if (busy) return;
    setBusy('save');
    try {
      const next = await api.settings.save({
        scultaEnabled: enabled,
        scultaPrintEnabled: printEnabled,
        scultaUnit: unit,
        scultaPrinter: printer,
        scultaMaterial: material,
      });
      onSettingsUpdated?.(next);
      window.dispatchEvent(new Event('nexus:refresh'));
      await refreshStatus();
      push('Réglages Sculta enregistrés.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const testEngine = async () => {
    if (busy) return;
    setBusy('test');
    setTestError(null);
    setTestResult(null);
    try {
      const result = await api.sculta.test();
      const elapsed = Number.isFinite(result.elapsedMs) ? `, ${Math.round(Number(result.elapsedMs))} ms` : '';
      const message = `Moteur Sculta opérationnel (version ${result.version || 'inconnue'}${elapsed}).`;
      setTestResult(message);
      push(message, 'success');
    } catch (err) {
      const message = errorMessage(err);
      setTestError(message);
      push(message, 'error');
    } finally {
      setBusy('');
    }
  };

  const loadProfiles = async () => {
    if (busy) return;
    setBusy('profiles');
    setProfileError(null);
    try {
      const result = await api.sculta.printProfiles();
      setProfiles(result);
      push(
        `${result.printers.length} imprimante(s) et ${result.materials.length} matière(s) chargées depuis sculta-print.`,
        'success',
      );
    } catch (err) {
      const message = errorMessage(err);
      setProfileError(message);
      push(message, 'error');
    } finally {
      setBusy('');
    }
  };

  const copyDiagnostic = async () => {
    if (busy) return;
    setBusy('diagnostic');
    try {
      await api.sculta.copyDiagnostic();
      push('Diagnostic Sculta copié dans le presse-papiers.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const installed = Boolean(status?.installed);
  const badgeText = installed
    ? `CLI Sculta prête${status?.version ? ` (${status.version})` : ''}`
    : 'CLI Sculta absente';
  const printProfilesAvailable = Boolean(
    status?.installed && status.printInstalled && status.enabled && enabled && printEnabled,
  );
  const profileText = (row: Record<string, unknown>, keys: string[]): string => {
    const parts = keys
      .map((key) => row[key])
      .filter((value) => value !== undefined && value !== null && String(value).trim() !== '')
      .map((value) => String(value));
    return parts.join(' · ');
  };

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Box className="h-4 w-4 text-neon" aria-hidden="true" /> CAO 3D avec Sculta
        </h2>
        <span
          role="status"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
            installed
              ? 'border-neon-lime/30 bg-neon-lime/10 text-neon-lime'
              : 'border-amber-400/30 bg-amber-400/10 text-amber-300'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${installed ? 'bg-neon-lime' : 'bg-amber-400'}`} aria-hidden="true" />
          {badgeText}
        </span>
      </div>
      <p className="mb-3 text-sm text-ink-dim">
        Moteur 3D local optionnel pour l’agent : création de pièces, contrôle géométrique et export
        GLB, STEP, 3MF, STL, OBJ, SVG ou PNG. Sculta reste une CLI externe que vous installez
        vous-même ; NEXUS-01 ne la télécharge pas et n’ouvre aucun port réseau.
      </p>

      {loadError && (
        <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {loadError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void refresh()} disabled={Boolean(busy)} className={smallButton}>
          {busy === 'refresh' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          Actualiser
        </button>
        <button type="button" onClick={() => void testEngine()} disabled={Boolean(busy)} className={smallButton}>
          {busy === 'test' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
          Tester le moteur
        </button>
        <button type="button" onClick={() => void copyDiagnostic()} disabled={Boolean(busy)} className={smallButton}>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copier le diagnostic
        </button>
      </div>

      {testResult && (
        <p role="status" className="mt-3 flex items-center gap-2 text-sm text-neon-lime">
          <CircleCheck className="h-4 w-4" aria-hidden="true" /> {testResult}
        </p>
      )}
      {testError && (
        <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {testError}
        </p>
      )}

      {status && (
        <dl className="mt-3 grid gap-2 rounded-xl border border-line bg-panel-2 p-3 font-mono text-[11px] text-ink-dim sm:grid-cols-2">
          <div><dt className="text-[10px] uppercase tracking-wider">CLI</dt><dd className="text-ink">{installed ? 'installée' : 'absente'}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Version</dt><dd className="text-ink">{status.version || '-'}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Commande</dt><dd className="break-all text-ink">{status.bin}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Outils agent</dt><dd className={status.toolsReady ? 'text-neon-lime' : 'text-amber-300'}>{status.toolsReady ? 'prêts' : status.enabled ? 'CLI absente' : 'désactivés'}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Unité par défaut</dt><dd className="text-ink">{status.unit}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Impression 3D</dt><dd className={status.printInstalled ? 'text-neon-lime' : 'text-amber-300'}>{status.printInstalled ? `sculta-print prête${status.printVersion ? ` (${status.printVersion})` : ''}` : 'sculta-print absente'}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Module impression</dt><dd className={status.printToolsReady ? 'text-neon-lime' : 'text-amber-300'}>{status.printEnabled ? (status.printToolsReady ? 'prêt (outils agent actifs)' : status.printInstalled ? 'Sculta et CLI requis' : 'sculta-print absente') : 'désactivé (option)'}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Commande impression</dt><dd className="break-all text-ink">{status.printBin || 'sculta-print'}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider">Dossier autorisé</dt><dd className="break-all text-ink">{status.allowedRoot || 'non défini'}</dd></div>
        </dl>
      )}

      {status && !installed && (
        <p className="mt-2 rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs text-ink-dim">
          CLI Sculta introuvable. Installez Sculta depuis le dépôt officiel, puis définissez{' '}
          <code className="font-mono">NEXUS_SCULTA_BIN</code> si la commande <code className="font-mono">sculta</code>{' '}
          n’est pas dans le PATH. Le dossier autorisé se règle dans l’onglet Agent.
        </p>
      )}

      <div className="mt-4 border-t border-line pt-4">
        <label className="flex items-start gap-2.5 text-sm">
          <input
            id="sculta-enabled"
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            disabled={Boolean(busy)}
            className="mt-0.5 h-4 w-4 accent-cyan-400"
          />
          <span>
            Activer les outils Sculta pour l’agent
            <span className="block text-xs text-ink-dim">
              L’agent peut évaluer un script, vérifier sa géométrie et exporter une pièce après votre confirmation.
            </span>
          </span>
        </label>

        <label className="mt-3 flex items-start gap-2.5 border-t border-line pt-3 text-sm">
          <input
            id="sculta-print-enabled"
            type="checkbox"
            checked={printEnabled}
            onChange={(event) => setPrintEnabled(event.target.checked)}
            disabled={Boolean(busy)}
            className="mt-0.5 h-4 w-4 accent-cyan-400"
          />
          <span>
            Activer le module d’impression 3D sculta-print (optionnel)
            <span className="block text-xs text-ink-dim">
              Profils d’imprimantes et de matières, contrôle d’imprimabilité, orientation automatique et
              export .3mf multi-couleur. Nécessite la CLI externe sculta-print et les outils Sculta activés.
            </span>
          </span>
        </label>

        <label htmlFor="sculta-unit" className="mb-1 mt-3 block text-xs font-semibold text-ink-dim">
          Unité par défaut des scripts Sculta
        </label>
        <select
          id="sculta-unit"
          value={unit}
          onChange={(event) => setUnit(event.target.value)}
          disabled={Boolean(busy)}
          className={inputClass}
        >
          {UNITS.map((row) => (
            <option key={row.value} value={row.value}>{row.label}</option>
          ))}
        </select>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="sculta-printer" className="mb-1 block text-xs font-semibold text-ink-dim">
              Imprimante 3D par défaut (facultatif)
            </label>
            <input
              id="sculta-printer"
              type="text"
              value={printer}
              onChange={(event) => setPrinter(event.target.value)}
              disabled={Boolean(busy)}
              placeholder="ex. bambu_a1"
              autoComplete="off"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="sculta-material" className="mb-1 block text-xs font-semibold text-ink-dim">
              Matière 3D par défaut (facultatif)
            </label>
            <input
              id="sculta-material"
              type="text"
              value={material}
              onChange={(event) => setMaterial(event.target.value)}
              disabled={Boolean(busy)}
              placeholder="ex. pla"
              autoComplete="off"
              className={inputClass}
            />
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-line bg-panel-2 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold">Profils d’impression sculta-print</p>
              <p className="text-[11px] text-ink-dim">
                Imprimantes (volume, buses, bobines multi-matériaux), matières et inserts thermiques lus depuis la CLI externe.
              </p>
            </div>
            <button
              id="sculta-load-profiles"
              type="button"
              onClick={() => void loadProfiles()}
              disabled={Boolean(busy) || !printProfilesAvailable}
              className={smallButton}
              title={printProfilesAvailable ? 'Lire les profils depuis sculta-print' : 'Activez et enregistrez Sculta et le module d’impression 3D'}
            >
              {busy === 'profiles' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
              Charger les profils d’impression
            </button>
          </div>
          {profileError && (
            <p role="alert" className="mt-2 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {profileError}
            </p>
          )}
          {profiles && (
            <div className="mt-3 grid max-h-64 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-dim">
                  Imprimantes ({profiles.printers.length})
                </p>
                <ul className="space-y-1.5">
                  {profiles.printers.slice(0, 30).map((row) => {
                    const id = String(row.id || '');
                    const label = String(row.name || id || 'Imprimante');
                    const slots = Number(row.multi_material_slots);
                    const volume = Array.isArray(row.build_volume_mm)
                      ? `${row.build_volume_mm.map((value) => String(value)).join(' × ')} mm`
                      : '';
                    const details = [
                      id,
                      Number.isFinite(slots) && slots > 0 ? `${slots} bobine(s)` : '',
                      volume,
                    ].filter(Boolean).join(' · ');
                    return (
                      <li key={id || label} className="flex items-center justify-between gap-2 text-xs">
                        <span className="min-w-0">
                          <strong className="font-medium text-ink">{label}</strong>
                          <span className="block text-[11px] text-ink-dim">{details}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (id) setPrinter(id);
                            push(`Imprimante sélectionnée : ${label}. Enregistrez les réglages Sculta.`, 'success');
                          }}
                          disabled={Boolean(busy) || !id}
                          aria-label={`Choisir l’imprimante ${label}`}
                          className={smallButton}
                        >
                          Choisir
                        </button>
                      </li>
                    );
                  })}
                  {profiles.printers.length === 0 && (
                    <li className="text-xs text-ink-dim">Aucune imprimante pour cette technologie.</li>
                  )}
                </ul>
              </div>
              <div>
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-dim">
                  Matières ({profiles.materials.length}) · {profiles.heatInserts.length} insert(s) thermique(s)
                </p>
                <ul className="space-y-1.5">
                  {profiles.materials.slice(0, 30).map((row) => {
                    const id = String(row.id || '');
                    const label = String(row.name || id || 'Matière');
                    const details = profileText(row, ['id', 'tech', 'max_overhang_deg']);
                    return (
                      <li key={id || label} className="flex items-center justify-between gap-2 text-xs">
                        <span className="min-w-0">
                          <strong className="font-medium text-ink">{label}</strong>
                          <span className="block text-[11px] text-ink-dim">{details}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (id) setMaterial(id);
                            push(`Matière sélectionnée : ${label}. Enregistrez les réglages Sculta.`, 'success');
                          }}
                          disabled={Boolean(busy) || !id}
                          aria-label={`Choisir la matière ${label}`}
                          className={smallButton}
                        >
                          Choisir
                        </button>
                      </li>
                    );
                  })}
                  {profiles.materials.length === 0 && (
                    <li className="text-xs text-ink-dim">Aucune matière pour cette technologie.</li>
                  )}
                </ul>
              </div>
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void saveSettings()}
            disabled={Boolean(busy)}
            className={smallButton}
          >
            {busy === 'save' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            Enregistrer les réglages Sculta
          </button>
        </div>
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-dim">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neon-lime" aria-hidden="true" />
        Les scripts sont exécutés par la CLI externe avec un délai maximal. Les imports restent dans le
        dossier autorisé et chaque export demande votre accord. L’impression 3D utilise la CLI externe
        optionnelle sculta-print (NEXUS_SCULTA_PRINT_BIN). Les exports sont aussi classés dans la
        bibliothèque CAO et copiés dans 03_Modeles si le cerveau Obsidian est activé. Sculta est publié
        sous licence GPL-3.0-or-later.
      </p>
    </section>
  );
}
