export type Row = Record<string, unknown>;

export function asRow(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {};
}

export function text(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

export function rowsFrom(action: unknown, preferred: string[] = []): Row[] {
  const data = asRow(action).data;
  if (Array.isArray(data)) return data.map((item) => (typeof item === 'object' && item ? asRow(item) : { name: text(item) }));
  const obj = asRow(data);
  for (const key of [...preferred, 'models', 'results', 'folders', 'devices', 'items', 'downloads', 'recommendations']) {
    if (Array.isArray(obj[key])) {
      return (obj[key] as unknown[]).map((item) => (typeof item === 'object' && item ? asRow(item) : { name: text(item) }));
    }
  }
  return [];
}

export function pretty(value: unknown): string {
  if (value === null || value === undefined) return '';
  try {
    const raw = JSON.stringify(value, null, 2);
    return raw.length > 2400 ? `${raw.slice(0, 2400)}…` : raw;
  } catch {
    return String(value);
  }
}

export function rowId(row: Row, index: number, keys: string[] = ['modelId', 'id', 'name', 'model', 'path', 'repo_id']): string {
  for (const key of keys) {
    const value = text(row[key]);
    if (value) return value;
  }
  return `#${index + 1}`;
}

export function tagOf(value: unknown): string {
  const row = asRow(value);
  return text(row._tag || row.tag);
}

export function residencyStateOf(row: Row): Row {
  return asRow(asRow(row.acquisitionState).residencyState);
}

export function residencyTag(row: Row): string {
  return tagOf(residencyStateOf(row));
}

export function acquisitionTag(row: Row): string {
  return tagOf(row.acquisitionState);
}

export function isLoaded(row: Row): boolean {
  const residency = residencyTag(row).toLowerCase();
  const serving = tagOf(row.servingState).toLowerCase();
  return row.loaded === true
    || row.running === true
    || row.status === 'loaded'
    || row.state === 'loaded'
    || residency === 'ready'
    || residency === 'loaded'
    || serving === 'ready';
}

export function progressValue(row: Row): number | null {
  const residency = residencyStateOf(row);
  const acquisition = asRow(row.acquisitionState);
  const fraction = row.fraction ?? residency.fraction ?? acquisition.fraction;
  if (typeof fraction === 'number' && Number.isFinite(fraction)) {
    return Math.max(0, Math.min(100, fraction <= 1 ? fraction * 100 : fraction));
  }
  const raw = row.progress ?? row.percent ?? row.percentage;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.min(100, raw <= 1 && row.progress !== undefined ? raw * 100 : raw));
  }
  if (typeof raw === 'string') {
    const match = raw.match(/\d+(?:[.,]\d+)?/);
    if (match) return Math.max(0, Math.min(100, Number(match[0].replace(',', '.'))));
  }
  return null;
}

export function modelStateText(row: Row): string {
  const residency = residencyStateOf(row);
  const residencyLabel = tagOf(residency);
  if (residencyLabel) {
    if (residencyLabel.toLowerCase() === 'loading') {
      const stage = text(residency.stage);
      const fraction = progressValue(row);
      const details = [stage, fraction !== null ? `${Math.round(fraction)} %` : ''].filter(Boolean).join(' ');
      return details ? `${residencyLabel} (${details})` : residencyLabel;
    }
    return residencyLabel;
  }
  const acquisition = acquisitionTag(row);
  if (acquisition) return acquisition;
  return text(row.status || row.state || row.phase || (isLoaded(row) ? 'loaded' : ''));
}

export function compactFacts(row: Row): string {
  const source = { ...asRow(row.detail), ...row };
  const keys: [string, string][] = [
    ['size', 'Taille'],
    ['size_gb', 'Taille (Go)'],
    ['size_bytes', 'Taille (octets)'],
    ['quantization', 'Quantification'],
    ['quant', 'Quantification'],
    ['speed', 'Vitesse'],
    ['speed_tokens_per_s', 'Vitesse (jetons/s)'],
    ['estimated_speed', 'Vitesse estimée'],
    ['tokens_per_second', 'Jetons/s'],
    ['placement', 'Placement'],
    ['location', 'Emplacement'],
    ['gpu_layers', 'Couches GPU'],
    ['vram_gb', 'VRAM (Go)'],
    ['ram_gb', 'RAM (Go)'],
  ];
  const parts: string[] = [];
  for (const [key, label] of keys) {
    const value = source[key];
    if (value === undefined || value === null || value === '') continue;
    const rendered = Array.isArray(value) ? value.map((item) => text(item)).join(', ') : text(value);
    if (rendered) parts.push(`${label} : ${rendered}`);
  }
  return parts.join(' · ');
}
