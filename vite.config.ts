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

export default defineConfig({
  base: './',
  plugins: [wasmInlinePlugin(), react(), tailwindcss(), cspPlugin()],
  server: { host: '127.0.0.1', port: 5199, strictPort: true },
  build: {
    outDir: 'dist',
    target: 'chrome130',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});
