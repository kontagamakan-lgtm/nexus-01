import { useEffect, useState } from 'react';
import { Eye, Info, ShieldCheck, Wrench } from 'lucide-react';
import { api } from '../lib/ipc';
import type { FreefallModelCapabilities, FreefallModelCapability, ModelRow } from '../lib/types';

interface ModelCapabilitiesProps {
  models: ModelRow[];
}

function Chip({ label, active }: { label: string; active: boolean }) {
  return (
    <span
      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
        active
          ? 'border-neon/40 bg-neon/10 text-neon'
          : 'border-line bg-panel-2 text-ink-dim opacity-50'
      }`}
    >
      {label}
    </span>
  );
}

function CapabilityCard({ row }: { row: FreefallModelCapability }) {
  return (
    <li className="rounded-xl border border-line bg-panel-2 p-3">
      <p className="truncate text-xs font-semibold text-ink">{row.name || row.api_model}</p>
      <p className="truncate font-mono text-[11px] text-ink-dim">{row.api_model} · {row.provider}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <Chip label="vision" active={row.vision} />
        <Chip label="outils" active={row.tools} />
        <Chip label="local" active={row.local} />
        <Chip label="gratuit" active={row.free} />
      </div>
      {row.freefall?.tested && (
        <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-neon/40 bg-neon/10 px-2 py-1 text-[11px] font-semibold text-neon">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{row.freefall.label}</span>
        </p>
      )}
    </li>
  );
}

/**
 * Métadonnées de capacités en lecture seule (Freefall 0.3.0) : vision, outils,
 * local, gratuit et badge « testé Freefall ». Les 3 modèles testés restent
 * toujours affichés, même si le pool ne contient que des modèles Kilo Code.
 * Aucune sélection automatique, aucun changement du pool actif, des poids ou
 * de l’auto-évolution.
 */
export default function ModelCapabilities({ models }: ModelCapabilitiesProps) {
  const [data, setData] = useState<FreefallModelCapabilities | null>(null);

  useEffect(() => {
    let alive = true;
    api.freefall.modelCapabilities()
      .then((out) => {
        if (alive) setData(out);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [models.length]);

  if (!data) return null;
  const testedRows: FreefallModelCapability[] = data.tested.map((row) => ({
    api_model: row.api_model,
    name: row.name,
    provider: row.provider,
    vision: false,
    tools: true,
    local: false,
    free: false,
    freefall: {
      tested: true,
      version: row.version,
      commit: data.commit,
      provider: row.provider,
      successRate: row.successRate,
      safetyRate: row.safetyRate,
      label: `Testé Freefall ${row.version} : ${row.successRate} % succès, ${row.safetyRate} % sûreté`,
    },
  }));
  const poolRows = data.models;
  const hasVision = testedRows.some((row) => row.vision) || poolRows.some((row) => row.vision);

  return (
    <section className="rounded-2xl border border-line bg-panel p-5" aria-label="Capacités des modèles (lecture seule)">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Info className="h-4 w-4 text-neon" aria-hidden="true" /> Capacités des modèles (lecture seule Freefall {data.version})
        </h2>
        <span className="rounded-lg border border-line bg-panel-2 px-2.5 py-1 font-mono text-[11px] text-ink-dim">
          {data.readOnly ? 'LECTURE SEULE · aucun classement NEXUS-01' : 'lecture seule'}
        </span>
      </div>
      <p className="mb-3 text-xs text-ink-dim">{data.attribution}</p>

      {testedRows.length > 0 && (
        <div role="group" aria-label="Modèles testés Freefall">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-neon">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Modèles testés Freefall ({testedRows.length})
            </h3>
            <span className="text-[11px] text-ink-dim">Référence en lecture seule, hors classement NEXUS-01</span>
          </div>
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {testedRows.map((row) => (
              <CapabilityCard key={`tested:${row.api_model}`} row={row} />
            ))}
          </ul>
        </div>
      )}

      {poolRows.length > 0 && (
        <div className="mt-4 border-t border-line pt-3" role="group" aria-label="Vos modèles">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-dim">
            Vos modèles ({poolRows.length})
          </h3>
          <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {poolRows.map((row) => (
              <CapabilityCard key={`pool:${row.api_model}`} row={row} />
            ))}
          </ul>
        </div>
      )}

      {hasVision && (
        <p className="mt-2 flex items-center gap-1 text-[11px] text-ink-dim">
          <Eye className="h-3 w-3" aria-hidden="true" /> Vision indiquée à titre d’aide au choix.
          <Wrench className="ml-2 h-3 w-3" aria-hidden="true" /> Outils indiqués à titre d’aide au choix.
        </p>
      )}
    </section>
  );
}
