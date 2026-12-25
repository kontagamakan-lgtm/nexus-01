import type { AffineBlockType, AffineDocBlock } from './types-affine';

export const BLOCK_TYPE_LABELS: Record<AffineBlockType, string> = {
  paragraph: 'Paragraphe',
  heading: 'Titre',
  list: 'Liste à puces',
  ordered: 'Liste numérotée',
  code: 'Code',
  callout: 'Encadré',
  quote: 'Citation',
  latex: 'LaTeX',
  table: 'Tableau Markdown',
  image: 'Image (data URL)',
  divider: 'Séparateur',
};

export const AFFINE_BLOCK_TYPES = Object.keys(BLOCK_TYPE_LABELS) as AffineBlockType[];

let seq = 0;
export function newBlock(type: AffineBlockType = 'paragraph', text = '', language = ''): AffineDocBlock {
  seq += 1;
  const id = `b-${Date.now().toString(36)}-${seq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return { id, type, text, ...(type === 'code' && language ? { language } : {}) };
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeImageUrl(value: string): string {
  const url = String(value || '').trim();
  return /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(url) ? url : '';
}

/** Convertit un Markdown simple en blocs locaux (paragraphes, titres, listes, code, tableaux, etc.). */
export function markdownToBlocks(markdown: string): AffineDocBlock[] {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: AffineDocBlock[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();
    if (!trimmed) {
      index += 1;
      continue;
    }
    if (/^```/.test(trimmed)) {
      const language = trimmed.slice(3).trim().split(/\s+/)[0] || '';
      index += 1;
      const body: string[] = [];
      while (index < lines.length && !/^```/.test(lines[index].trim())) {
        body.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(newBlock('code', body.join('\n'), language));
      continue;
    }
    if (/^\$\$\s*$/.test(trimmed)) {
      index += 1;
      const body: string[] = [];
      while (index < lines.length && !/^\$\$\s*$/.test(lines[index].trim())) {
        body.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(newBlock('latex', body.join('\n')));
      continue;
    }
    if (/^(?:---|\*\*\*|___)\s*$/.test(trimmed)) {
      blocks.push(newBlock('divider', ''));
      index += 1;
      continue;
    }
    const heading = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (heading) {
      blocks.push(newBlock('heading', heading[1].trim()));
      index += 1;
      continue;
    }
    const image = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (image) {
      const url = safeImageUrl(image[2]);
      if (url) blocks.push(newBlock('image', url));
      else blocks.push(newBlock('paragraph', trimmed));
      index += 1;
      continue;
    }
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length && /^([-*+]|\d+[.)])\s+/.test(lines[index].trim())) {
        if (/^[-*+]\s+/.test(lines[index].trim())) items.push(lines[index].trim().replace(/^[-*+]\s+/, ''));
        else break;
        index += 1;
      }
      blocks.push(newBlock('list', items.join('\n')));
      continue;
    }
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length && /^\d+[.)]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^\d+[.)]\s+/, ''));
        index += 1;
      }
      blocks.push(newBlock('ordered', items.join('\n')));
      continue;
    }
    if (/^>\s*\[!(?:NOTE|INFO|TIP|WARNING|IMPORTANT)\]/i.test(trimmed)) {
      const body: string[] = [];
      while (index < lines.length && /^>/.test(lines[index].trim())) {
        body.push(lines[index].trim().replace(/^>\s?/, '').replace(/^\[![A-Z]+\]\s*/i, ''));
        index += 1;
      }
      blocks.push(newBlock('callout', body.join('\n')));
      continue;
    }
    if (/^>/.test(trimmed)) {
      const body: string[] = [];
      while (index < lines.length && /^>/.test(lines[index].trim())) {
        body.push(lines[index].trim().replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push(newBlock('quote', body.join('\n')));
      continue;
    }
    if (trimmed.includes('|') && index + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1])) {
      const tableLines = [lines[index], lines[index + 1]];
      index += 2;
      while (index < lines.length && lines[index].trim() && lines[index].includes('|')) {
        tableLines.push(lines[index]);
        index += 1;
      }
      blocks.push(newBlock('table', tableLines.join('\n').trim()));
      continue;
    }
    const paragraph: string[] = [trimmed];
    index += 1;
    while (index < lines.length) {
      const next = lines[index].trim();
      if (!next) break;
      if (/^(?:```|\$\$|#{1,3}\s|>\s?|[-*+]\s|\d+[.)]\s|!\[|---)/.test(next)) break;
      paragraph.push(next);
      index += 1;
    }
    blocks.push(newBlock('paragraph', paragraph.join(' ')));
  }
  return blocks.length > 0 ? blocks : [newBlock('paragraph', '')];
}

/** Exporte les blocs en Markdown lisible, sans script ni HTML brut. */
export function blocksToMarkdown(blocks: AffineDocBlock[]): string {
  const parts: string[] = [];
  for (const block of blocks) {
    const text = String(block?.text ?? '');
    switch (block?.type) {
      case 'heading':
        if (text.trim()) parts.push(`## ${text.trim()}`);
        break;
      case 'list':
        if (text.trim()) parts.push(text.split('\n').map((line) => `- ${line.replace(/^[-*+]\s+/, '')}`).join('\n'));
        break;
      case 'ordered':
        if (text.trim()) parts.push(text.split('\n').map((line, i) => `${i + 1}. ${line.replace(/^\d+[.)]\s+/, '')}`).join('\n'));
        break;
      case 'code':
        parts.push(`\`\`\`${block.language || ''}\n${text}\n\`\`\``);
        break;
      case 'callout':
        if (text.trim()) parts.push(`> [!NOTE]\n${text.split('\n').map((line) => `> ${line}`).join('\n')}`);
        break;
      case 'quote':
        if (text.trim()) parts.push(text.split('\n').map((line) => `> ${line}`).join('\n'));
        break;
      case 'latex':
        if (text.trim()) parts.push(`$$\n${text}\n$$`);
        break;
      case 'table':
        if (text.trim()) parts.push(text.trim());
        break;
      case 'image': {
        const url = safeImageUrl(text);
        if (url) parts.push(`![Image](${url})`);
        break;
      }
      case 'divider':
        parts.push('---');
        break;
      case 'paragraph':
      default:
        if (text.trim()) parts.push(text.trim());
        break;
    }
  }
  return `${parts.join('\n\n').trim()}\n`;
}

function tableToHtml(text: string): string {
  const lines = String(text || '').split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return `<pre>${escapeHtml(text)}</pre>`;
  const cells = (line: string) => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  const header = cells(lines[0]);
  const rows = lines.slice(2).map(cells);
  return `<table><thead><tr>${header.map((cell) => `<th>${escapeHtml(cell)}</th>`).join('')}</tr></thead><tbody>${rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
}

/** Produit un HTML autonome et échappé, imprimable en PDF via le dialogue du navigateur. */
export function blocksToHtml(blocks: AffineDocBlock[], title = 'Document'): string {
  const body = blocks.map((block) => {
    const text = String(block?.text ?? '');
    const safe = escapeHtml(text);
    switch (block?.type) {
      case 'heading': return `<h2>${safe}</h2>`;
      case 'list': return `<ul>${text.split('\n').map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`;
      case 'ordered': return `<ol>${text.split('\n').map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ol>`;
      case 'code': return `<pre><code>${safe}</code></pre>`;
      case 'callout': return `<blockquote class="callout"><p>${safe.replace(/\n/g, '<br>')}</p></blockquote>`;
      case 'quote': return `<blockquote><p>${safe.replace(/\n/g, '<br>')}</p></blockquote>`;
      case 'latex': return `<div class="latex">$$${safe}$$</div>`;
      case 'table': return tableToHtml(text);
      case 'image': {
        const url = safeImageUrl(text);
        return url ? `<img src="${escapeHtml(url)}" alt="Image du document">` : '';
      }
      case 'divider': return '<hr>';
      case 'paragraph':
      default: return text.trim() ? `<p>${safe.replace(/\n/g, '<br>')}</p>` : '';
    }
  }).join('\n');
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title || 'Document')}</title>
<style>
body{font-family:system-ui,sans-serif;line-height:1.6;max-width:780px;margin:2rem auto;padding:0 1rem;color:#111}
pre{white-space:pre-wrap;background:#f4f4f5;padding:.8rem;border-radius:6px}
blockquote{border-left:4px solid #94a3b8;margin:1rem 0;padding:.4rem 1rem;color:#334155}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:.4rem .6rem;text-align:left}
img{max-width:100%;height:auto}.latex{font-family:ui-monospace,monospace;background:#f8fafc;padding:.6rem}
</style>
</head>
<body>
${body}
</body>
</html>
`;
}
