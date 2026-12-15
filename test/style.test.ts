import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function listFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full);
    return /\.(css|html|ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

const files = [...listFiles(path.join(root, 'src')), path.join(root, 'index.html')].map(
  (file) => ({
    name: path.relative(root, file).replace(/\\/g, '/'),
    text: fs.readFileSync(file, 'utf8'),
  }),
);

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

function hueOf(r: number, g: number, b: number): number | null {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return null;
  const light = (max + min) / 2;
  if (light < 0.15 || light > 0.9) return null;
  const saturation = delta / (1 - Math.abs(2 * light - 1));
  if (saturation < 0.35) return null;
  let hue: number;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return (hue * 60 + 360) % 360;
}

function isViolet(r: number, g: number, b: number): boolean {
  const hue = hueOf(r, g, b);
  return hue !== null && hue >= 235 && hue <= 315;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.slice(1);
  const full = value.length <= 4 ? [...value].map((char) => char + char).join('') : value;
  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ];
}

function openingTag(source: string, start: number): string {
  let depth = 0;
  let quote: string | null = null;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
    } else if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
    } else if (char === '>' && depth === 0) {
      return source.slice(start, index + 1);
    }
  }
  return source.slice(start);
}

describe('style de l’interface', () => {
  it('ne contient pas de violet', () => {
    const bannedWord = /\b(?:indigo|violet|purple|fuchsia|magenta)\b/gi;
    const problems: string[] = [];

    for (const { name, text } of files) {
      for (const match of text.matchAll(bannedWord)) {
        problems.push(
          `${name}:${lineOf(text, match.index ?? 0)} : couleur interdite « ${match[0]} »`,
        );
      }
      for (const match of text.matchAll(
        /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\b/gi,
      )) {
        const [r, g, b] = hexToRgb(match[0]);
        if (isViolet(r, g, b)) {
          problems.push(`${name}:${lineOf(text, match.index ?? 0)} : violet ${match[0]}`);
        }
      }
      for (const match of text.matchAll(
        /\brgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/gi,
      )) {
        const r = Number(match[1]) / 255;
        const g = Number(match[2]) / 255;
        const b = Number(match[3]) / 255;
        if (isViolet(r, g, b)) {
          problems.push(`${name}:${lineOf(text, match.index ?? 0)} : violet ${match[0]}`);
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it('garde des boutons à coins arrondis, sans bouton en pilule', () => {
    const problems: string[] = [];

    for (const { name, text } of files.filter((file) => file.name.endsWith('.tsx'))) {
      for (const match of text.matchAll(/<button\b/g)) {
        const start = match.index ?? 0;
        const tag = openingTag(text, start);
        if (/\brounded-full\b/.test(tag)) {
          problems.push(`${name}:${lineOf(text, start)} : bouton en pilule (rounded-full)`);
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it('n’utilise pas de tiret long dans les textes', () => {
    const problems: string[] = [];

    for (const { name, text } of files) {
      for (const match of text.matchAll(/\u2014|&mdash;|\\u2014/g)) {
        problems.push(`${name}:${lineOf(text, match.index ?? 0)} : tiret long`);
      }
    }

    expect(problems).toEqual([]);
  });
});
