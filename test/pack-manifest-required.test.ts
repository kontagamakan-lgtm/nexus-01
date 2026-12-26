/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const packManifest = require('../electron/pack-manifest.cjs') as any;
const skills = require('../electron/skills.cjs') as any;
const commands = require('../electron/commands.cjs') as any;
const artifacts = require('../electron/artifacts.cjs') as any;
const audit = require('../electron/audit.cjs') as any;

const echoCrypto = {
  encrypt: async (value: string) => value,
  decrypt: async (value: string) => value,
};

const PACKS = [
  { id: 'aas', modulePath: '../electron/aas-pack.cjs', blockedEvent: 'aas_import_blocked' },
  { id: 'autohedge', modulePath: '../electron/autohedge-pack.cjs', blockedEvent: 'autohedge_import_blocked' },
  { id: 'affine', modulePath: '../electron/affine-pack.cjs', blockedEvent: 'affine_import_blocked' },
  { id: 'design-dna', modulePath: '../electron/design-dna-pack.cjs', blockedEvent: 'design_import_blocked' },
  { id: 'ecc', modulePath: '../electron/ecc-pack.cjs', blockedEvent: 'ecc_import_blocked' },
  { id: 'enquete', modulePath: '../electron/enquete-pack.cjs', blockedEvent: 'enquete_import_blocked' },
  { id: 'freefall', modulePath: '../electron/freefall-pack.cjs', blockedEvent: 'freefall_pack_import_blocked' },
  { id: 'humanizer', modulePath: '../electron/humanizer-pack.cjs', blockedEvent: 'humanizer_import_blocked' },
  { id: 'mailflare', modulePath: '../electron/mailflare-pack.cjs', blockedEvent: 'mailflare_import_blocked' },
  { id: 'infisical', modulePath: '../electron/infisical-pack.cjs', blockedEvent: 'infisical_import_blocked' },
  { id: 'open-seo', modulePath: '../electron/openseo-pack.cjs', blockedEvent: 'openseo_import_blocked' },
  { id: 'paperclip', modulePath: '../electron/paperclip-pack.cjs', blockedEvent: 'paperclip_import_blocked' },
  { id: 'playwright-mcp', modulePath: '../electron/playwright-mcp-pack.cjs', blockedEvent: 'playwright_pack_import_blocked' },
  { id: 'public-apis', modulePath: '../electron/public-apis-pack.cjs', blockedEvent: 'public_apis_import_blocked' },
  { id: 'rag-anything', modulePath: '../electron/rag-anything-pack.cjs', blockedEvent: 'rag_anything_import_blocked' },
  { id: 'stickman', modulePath: '../electron/stickman-pack.cjs', blockedEvent: 'stickman_import_blocked' },
  { id: 'superpowers', modulePath: '../electron/superpowers-pack.cjs', blockedEvent: 'superpowers_import_blocked' },
  { id: 'ui-ux-pro-max', modulePath: '../electron/ui-ux-pro-max-pack.cjs', blockedEvent: 'uiux_import_blocked' },
  { id: 'unslop-anything', modulePath: '../electron/unslop-anything-pack.cjs', blockedEvent: 'unslop_import_blocked' },
  { id: 'umami', modulePath: '../electron/umami-pack.cjs', blockedEvent: 'umami_import_blocked' },
  { id: 'yt-dlp', modulePath: '../electron/ytdlp-pack.cjs', blockedEvent: 'ytdlp_pack_import_blocked' },
];

describe('refus des manifestes absents', () => {
  it.each(PACKS)('$id refuse un manifeste absent, journalise le blocage et n’importe rien', async ({ id, modulePath, blockedEvent }) => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), `nexus-${id}-no-manifest-`));
    await artifacts.init({ dir: dataDir, encrypt: echoCrypto.encrypt, decrypt: echoCrypto.decrypt });
    try {
      const pack = require(modulePath) as any;
      const spy = vi.spyOn(packManifest, 'readManifest').mockReturnValue(null);
      try {
        const catalog = pack.list();
        expect(catalog.manifest).toBeNull();
        expect(catalog.manifestStatus.ok).toBe(false);
        expect(catalog.manifestStatus.problems.join(' ')).toContain('Manifeste absent');
        expect(() => pack.importItems(dataDir, {})).toThrow(/Manifeste du pack invalide/);
        expect(skills.list(dataDir)).toEqual([]);
        expect(commands.list(dataDir)).toEqual([]);
        expect(audit.listEvents(dataDir, 50).some((event: any) => event.type === blockedEvent)).toBe(true);
      } finally {
        spy.mockRestore();
      }
    } finally {
      artifacts.reset();
      fs.rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
