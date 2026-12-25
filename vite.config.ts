import fs from 'node:fs';
import path from 'node:path';
import { transform } from 'esbuild';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { wasmInlinePlugin } from './scripts/wasm-inline.ts';

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/** Ajoute la politique de sécurité seulement dans le build : en dev, React injecte un script en ligne. */
function cspPlugin(): Plugin {
  return {
    name: 'nexus-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const tag = `    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n`;
      return html.replace('</head>', `${tag}  </head>`);
    },
  };
}

/**
 * BlockSuite 0.22.4 publie ses exports vers des sources TypeScript et ses dist
 * contiennent encore des champs `accessor` que Chromium n'exécute pas.
 * Le POC est résolu vers les dist JS, puis ces champs sont abaissés par esbuild.
 */
function blocksuitePocPlugin(): Plugin {
  const root = path.resolve(process.cwd(), 'node_modules', '@blocksuite');
  const packages = new Map<string, { exports?: Record<string, unknown> }>();
  return {
    name: 'nexus-blocksuite-poc',
    enforce: 'pre',
    resolveId(source, importer) {
      const parent = String(importer || '').replace(/\\/g, '/').split('?')[0];
      if (source === 'zod' && parent.includes('/node_modules/@blocksuite/')) {
        return '\0zod-compat';
      }
      if (importer && source.startsWith('.') && source.endsWith('.css')) {
        if (parent.includes('/node_modules/@blocksuite/')) {
          const candidate = path.resolve(path.dirname(importer), `${source}.js`);
          if (fs.existsSync(candidate)) return `\0bs-css:${candidate.replace(/\\/g, '/')}`;
        }
      }
      if (!source.startsWith('@blocksuite/')) return null;
      const parts = source.split('/');
      if (parts.length < 2) return null;
      const dir = path.join(root, parts[1]);
      const pkgFile = path.join(dir, 'package.json');
      if (!fs.existsSync(pkgFile)) return null;
      let pkg = packages.get(dir);
      if (!pkg) {
        pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')) as { exports?: Record<string, unknown> };
        packages.set(dir, pkg);
      }
      const key = parts.length > 2 ? `./${parts.slice(2).join('/')}` : '.';
      const raw = pkg.exports?.[key];
      let target: unknown = raw;
      if (raw && typeof raw === 'object') {
        const conditions = raw as { import?: unknown; default?: unknown };
        target = conditions.import ?? conditions.default;
      }
      if (typeof target !== 'string' || !target.startsWith('./src/')) return null;
      const distFile = path.join(dir, 'dist', target.slice(6).replace(/\.ts$/, '.js'));
      return fs.existsSync(distFile) ? distFile : null;
    },
    load(id) {
      if (id === '\0zod-compat') {
        return [
          "import { z, ZodFunction } from 'zod';",
          'z.config({ jitless: true });',
          "if (typeof ZodFunction.prototype.args !== 'function') {",
          '  ZodFunction.prototype.args = function (...types) { return this.input(...types); };',
          '  ZodFunction.prototype.returns = function (type) { return this.output(type); };',
          '}',
          'export { z };',
          "export * from 'zod';",
          'export default z;',
        ].join('\n');
      }
      if (!id.startsWith('\0bs-css:')) return null;
      const file = id.slice(8);
      if (file.endsWith('/affine-block-note/dist/note-edgeless-block.css.js')) {
        return [
          'export const ACTIVE_NOTE_EXTRA_PADDING = 20;',
          "export const edgelessNoteContainer = 'nexus-bs-note-container';",
          "export const collapseButton = 'nexus-bs-note-collapse';",
          "export const noteBackground = 'nexus-bs-note-bg';",
          "export const clipContainer = 'nexus-bs-note-clip';",
          "export const collapsedContent = 'nexus-bs-note-collapsed';",
        ].join('\n');
      }
      if (file.endsWith('/affine-block-note/dist/components/edgeless-note-background.css.js')) {
        return "export const background = 'nexus-bs-note-background';";
      }
      if (file.endsWith('/affine-block-note/dist/components/edgeless-page-block-title.css.js')) {
        return "export const pageBlockTitle = 'nexus-bs-page-title';";
      }
      const source = fs.readFileSync(file, 'utf8');
      const names = [...source.matchAll(/export\s+const\s+([A-Za-z_$][\w$]*)\s*=/g)].map((match) => match[1]);
      return names
        .map((name) =>
          name === 'ACTIVE_NOTE_EXTRA_PADDING'
            ? `export const ${name} = 20;`
            : `export const ${name} = 'nexus-bs-${name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)}';`,
        )
        .join('\n');
    },
    async transform(code, id) {
      const file = id.split('?')[0].split('#')[0].replace(/\\/g, '/');
      if (!file.includes('/node_modules/@blocksuite/') || !file.endsWith('.js')) return null;
      if (!/\baccessor\s+[\w$]/.test(code)) return null;
      const result = await transform(code, { loader: 'js', target: 'chrome130', format: 'esm', sourcefile: id });
      return { code: result.code, map: null };
    },
  };
}

/**
 * L’optimiseur Rolldown résout les exports `@blocksuite/*` vers leurs sources
 * TypeScript et conserve `override accessor`, que le parseur JavaScript refuse.
 * En dev, on exclut ces paquets de la pré-compilation : Vite les sert via
 * blocksuitePocPlugin (dist JS et champs `accessor` abaissés), comme au build.
 */
function blocksuiteDevExcludePlugin(): Plugin {
  return {
    name: 'nexus-blocksuite-dev-exclude',
    config() {
      const root = path.resolve(process.cwd(), 'node_modules', '@blocksuite');
      if (!fs.existsSync(root)) return;
      const exclude = fs.readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => `@blocksuite/${entry.name}`);
      return { optimizeDeps: { exclude } };
    },
  };
}

/**
 * DRACOLoader et KTX2Loader émettent des décodeurs bruts via `new URL`.
 * Le visualiseur remplace leur chargement par les décodeurs inline locaux :
 * ces fichiers ne sont jamais demandés et ne doivent pas être livrés.
 */
function dropUnusedDecoderAssetsPlugin(): Plugin {
  return {
    name: 'nexus-drop-unused-decoder-assets',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (/^(draco_decoder-.*\.(js|wasm)|draco_wasm_wrapper-.*\.js|basis_transcoder-.*\.(js|wasm))$/.test(path.basename(fileName))) {
          delete bundle[fileName];
        }
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [blocksuiteDevExcludePlugin(), blocksuitePocPlugin(), wasmInlinePlugin(), dropUnusedDecoderAssetsPlugin(), react(), tailwindcss(), cspPlugin()],
  server: { host: '127.0.0.1', port: 5199, strictPort: true },
  build: {
    outDir: 'dist',
    target: 'chrome130',
    sourcemap: false,
    chunkSizeWarningLimit: 3000,
  },
});
