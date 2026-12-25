import { defineConfig } from 'vitest/config';
import { wasmInlinePlugin } from './scripts/wasm-inline.ts';

export default defineConfig({
  plugins: [wasmInlinePlugin()],
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    reporters: ['default'],
    // Deux travailleurs en parallèle : évite les échecs de démarrage des processus
    // Vitest sous Windows, sans réduire les tests ni leur isolation. Les délais
    // gardent une marge pour les tests qui lancent Python, Electron ou une CLI
    // externe pendant que l’autre travailleur exécute un test lourd.
    maxWorkers: 2,
    testTimeout: 60000,
    hookTimeout: 30000,
    coverage: {
      provider: 'v8',
      include: ['electron/**/*.cjs', 'src/**/*.{ts,tsx}'],
      reporter: ['text', 'html', 'json-summary'],
      reportsDirectory: 'coverage',
      thresholds: {
        lines: 83,
        statements: 81,
        functions: 80,
        branches: 75,
      },
    },
  },
});
