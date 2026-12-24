import type { GenerationRow } from '../lib/types';

export default function FitnessChart({ data }: { data: GenerationRow[] }) {
  if (data.length < 2) {
    return (
      <div className="flex h-48 items-center justify-center px-6 text-center text-sm leading-relaxed text-ink-dim">
        Il faut au moins deux cycles pour dessiner la courbe. Lancez un cycle de plus : chaque point
        montrera la note (fitness) obtenue.
      </div>
    );
  }

  const W = 640;
  const H = 240;
  const PX = 42;
  const PY = 28;
  const n = data.length;
  const x = (i: number) => PX + (i * (W - PX * 2)) / (n - 1);
  const y = (f: number) => H - PY - (Math.max(0, Math.min(100, f)) / 100) * (H - PY * 2);
  const pts = data.map((row, i) => [x(i), y(row.fitness)] as const);
  const line = pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const area = `M ${pts[0][0]},${H - PY} L ${pts.map((p) => `${p[0]},${p[1]}`).join(' L ')} L ${pts[n - 1][0]},${H - PY} Z`;
  const last = data[n - 1];
  const tickEvery = Math.max(1, Math.ceil(n / 8));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label={`Courbe de fitness sur ${n} générations, dernière valeur ${last.fitness.toFixed(1)} pour cent`}
    >
      <defs>
        <linearGradient id="fit-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="fit-line" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#2dd4bf" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      {[0, 25, 50, 75, 100].map((grade) => (
        <g key={grade}>
          <line
            x1={PX}
            x2={W - PX}
            y1={y(grade)}
            y2={y(grade)}
            stroke="#1b2437"
            strokeWidth="1"
            strokeDasharray={grade === 0 ? undefined : '3 5'}
          />
          <text
            x={PX - 8}
            y={y(grade) + 4}
            textAnchor="end"
            fontSize="11"
            fill="#94a3b8"
            fontFamily="Cascadia Mono, Consolas, monospace"
          >
            {grade}
          </text>
        </g>
      ))}
      <path d={area} fill="url(#fit-area)" />
      <polyline
        points={line}
        fill="none"
        stroke="url(#fit-line)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pts.map((p, i) => (
        <circle
          key={data[i].id}
          cx={p[0]}
          cy={p[1]}
          r={i === n - 1 ? 5 : 3}
          fill={i === n - 1 ? '#22d3ee' : '#0a0f19'}
          stroke="#22d3ee"
          strokeWidth="1.5"
        />
      ))}
      <text
        x={pts[n - 1][0]}
        y={pts[n - 1][1] - 12}
        textAnchor="end"
        fontSize="12"
        fill="#22d3ee"
        fontFamily="Cascadia Mono, Consolas, monospace"
      >
        {last.fitness.toFixed(1)} %
      </text>
      {data.map((row, i) =>
        i % tickEvery === 0 || i === n - 1 ? (
          <text
            key={`x-${row.id}`}
            x={x(i)}
            y={H - 8}
            textAnchor="middle"
            fontSize="11"
            fill="#94a3b8"
            fontFamily="Cascadia Mono, Consolas, monospace"
          >
            G{row.generation}
          </text>
        ) : null,
      )}
    </svg>
  );
}
