import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Transforme un import `*.wasm?inline` en data URL locale, sans téléchargement. */
export function wasmInlinePlugin(): Plugin {
  return {
    name: 'nexus-wasm-inline',
    enforce: 'pre',
    load(id) {
      const [file, query = ''] = id.split('?');
      if (!file.endsWith('.wasm') || !query.split('&').includes('inline')) return null;
      const base64 = readFileSync(file).toString('base64');
      return `export default "data:application/wasm;base64,${base64}";`;
    },
  };
}
