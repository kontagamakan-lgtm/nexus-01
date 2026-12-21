/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const m = require('../electron/magnitude.cjs') as any;

describe('Magnitude : helpers purs et validation', () => {
  it('reconnaît les URL locales, distantes et les variantes de sortie', () => {
    expect(m.isMagnitudeEndpoint('')).toBe(false);
    expect(m.isMagnitudeEndpoint('pas une url :10100/inference/v1')).toBe(true);
    expect(m.isMagnitudeEndpoint('https://magnitude.local/v1')).toBe(true);
    expect(m.isMagnitudeEndpoint('https://api.exemple.test/v1')).toBe(false);

    expect(m.isLocalEndpoint('')).toBe(false);
    expect(m.isLocalEndpoint('https://api.exemple.test/v1')).toBe(false);
    expect(m.isLocalEndpoint('http://127.0.0.1:11434/v1')).toBe(true);
    expect(m.isLocalEndpoint('http://[::1]:10100/inference/v1')).toBe(true);
    expect(m.isLocalEndpoint('https://localhost/v1')).toBe(false);
    expect(m.isLocalEndpoint('pasuneurl')).toBe(false);

    expect(m.isLoopbackUrl('')).toBe(false);
    expect(m.isLoopbackUrl('http://localhost:8080/v1')).toBe(true);
    expect(m.isLoopbackUrl('http://[::1]:8080')).toBe(true);
    expect(m.isLoopbackUrl('https://api.exemple.test')).toBe(false);

    expect(m.isPlainHttpRemote('')).toBe(false);
    expect(m.isPlainHttpRemote('http://api.exemple.test/v1')).toBe(true);
    expect(m.isPlainHttpRemote('http://127.0.0.1:11434/v1')).toBe(false);
    expect(m.isPlainHttpRemote('https://api.exemple.test/v1')).toBe(false);
    expect(m.isPlainHttpRemote('%%%')).toBe(false);

    expect(m.healthUrlFor('')).toBe(m.LOCAL_HEALTH_URL);
    expect(m.healthUrlFor('https://api.exemple.test:8443/inference/v1')).toBe(
      'https://api.exemple.test:8443/health',
    );
    expect(m.healthUrlFor('http://[invalide')).toBe(m.LOCAL_HEALTH_URL);
  });

  it('normalise les sorties status et update, y compris les variantes rares', () => {
    const status = m.parseStatusOutput(
      [
        'Magnitude service',
        '  Runtime         Starting',
        '  Owner           Tray',
        '  Version         1.2.3 (pinned to 1.2.0)',
        '  Address         127.0.0.1:10100',
        '  Active model    modele-local',
        '  Starts at login  Enabled',
        '  Tray            Running',
        '  Retrying        non',
        '  Inconnu         ignoré',
        '  On this computer:   http://127.0.0.1:10100',
      ].join('\n'),
    );
    expect(status).toMatchObject({
      runtime: 'Starting',
      running: true,
      owner: 'Tray',
      version: '1.2.3',
      pinnedVersion: '1.2.0',
      address: '127.0.0.1:10100',
      activeModel: 'modele-local',
      startsAtLogin: 'Enabled',
      tray: 'Running',
      retrying: 'non',
      endpoint: 'http://127.0.0.1:10100',
    });
    expect(m.parseStatusOutput('')).toMatchObject({ runtime: '', running: false, raw: '' });

    expect(m.parseUpdateOutput('')).toMatchObject({ state: 'message' });
    expect(m.parseUpdateOutput('Checking for updates...')).toMatchObject({ state: 'checking' });
    expect(m.parseUpdateOutput('Downloading Magnitude 1.2.3: 10 %')).toMatchObject({
      state: 'downloading',
      availableVersion: '1.2.3',
    });
    expect(m.parseUpdateOutput('Preparing Magnitude 1.2.3.')).toMatchObject({
      state: 'preparing',
      availableVersion: '1.2.3',
    });
    expect(m.parseUpdateOutput('Magnitude 1.2.3 was installed.')).toMatchObject({
      installedVersion: '1.2.3',
    });
    expect(m.parseUpdateOutput('Magnitude 1.2.3 is already installed.')).toMatchObject({
      installedVersion: '1.2.3',
    });
    expect(
      m.parseUpdateOutput('Magnitude 1.2.3 is ready to install.\nNote : currently running 1.2.0)'),
    ).toMatchObject({
      state: 'ready',
      availableVersion: '1.2.3',
      runningVersion: '1.2.0',
    });
    expect(m.parseUpdateOutput('Pinned to Magnitude beta.')).toMatchObject({
      state: 'pinned',
      pinnedVersion: 'beta',
    });
    expect(m.parseUpdateOutput('No update check has completed yet.')).toMatchObject({
      state: 'unknown',
    });
  });

  it('estime la capacité mémoire et le parallélisme avec des données partielles', () => {
    expect(m.capacityFrom(null, null)).toEqual({ vramGB: null, ramGB: null });
    expect(
      m.capacityFrom(
        {
          hardware: {
            totalSystemMemoryBytes: 32 * 1024 ** 3,
            memoryDomains: [
              { kind: 'PhysicalDevice', totalBytes: 8 * 1024 ** 3 },
              { kind: 'System' },
              null,
            ],
          },
        },
        null,
      ),
    ).toEqual({ vramGB: 8, ramGB: 32 });
    expect(
      m.capacityFrom(
        {},
        {
          pools: [
            { kind: 'PhysicalDevice', physicalBytes: 4 * 1024 ** 3 },
            { kind: 'System', physicalBytes: 16 * 1024 ** 3 },
            { kind: 'System', physicalBytes: 8 * 1024 ** 3 },
            null,
            { physicalBytes: -1 },
          ],
        },
      ),
    ).toEqual({ vramGB: 4, ramGB: 16 });
    expect(m.capacityFrom({ gpuMemoryBytes: 6 * 1024 ** 3, totalRamMb: 16384 }, null)).toEqual({
      vramGB: 6,
      ramGB: 16,
    });
    expect(
      m.capacityFrom(
        { gpuMemoryBytes: 4 * 1024 ** 3, systemMemoryBytes: 8 * 1024 ** 3 },
        null,
      ),
    ).toEqual({ vramGB: 4, ramGB: 8 });
    expect(m.capacityFrom({ nested: { vram: '4096' } }, null)).toEqual({
      vramGB: 4096,
      ramGB: 4096,
    });

    const vramFort = m.recommendParallelFor(
      { hardware: { memoryDomains: [{ kind: 'PhysicalDevice', totalBytes: 16 * 1024 ** 3 }] } },
      null,
      2,
    );
    expect(vramFort).toMatchObject({ recommended: 2, vramGB: 16, warning: '' });
    expect(m.recommendParallelFor({ totalSystemMemoryBytes: 16 * 1024 ** 3 }, null, 1)).toMatchObject({
      recommended: 1,
      warning: '',
    });
    const vramLimite = m.recommendParallelFor(
      { memoryDomains: [{ kind: 'PhysicalDevice', totalBytes: 8 * 1024 ** 3 }] },
      null,
      5,
    );
    expect(vramLimite.recommended).toBe(1);
    expect(vramLimite.warning).toMatch(/dépasse/);
    const ramSeule = m.recommendParallelFor({ totalSystemMemoryBytes: 32 * 1024 ** 3 }, null, 3);
    expect(ramSeule.reason).toMatch(/RAM/);
    expect(ramSeule.reason).not.toMatch(/VRAM/);
    const mixte = m.recommendParallelFor(
      {
        totalSystemMemoryBytes: 32 * 1024 ** 3,
        memoryDomains: [{ kind: 'PhysicalDevice', totalBytes: 4 * 1024 ** 3 }],
      },
      null,
      3,
    );
    expect(mixte.reason).toMatch(/VRAM et/);
    expect(m.recommendParallelFor(null, null, 2)).toMatchObject({ recommended: 2, warning: '' });
    expect(m.recommendParallelFor(null, null, 0).warning).toMatch(/dépasse/);
    expect(m.recommendParallelFor(null, null, 9).warning).toMatch(/dépasse/);

    expect(m.modelSizeGb(null)).toBeNull();
    expect(m.modelSizeGb({})).toBeNull();
    expect(m.modelSizeGb({ size: '4.7 Go' })).toBe(4.7);
    expect(m.modelSizeGb({ size_bytes: 5 * 1024 ** 3 })).toBe(5);
    expect(m.modelSizeGb({ size: 0 })).toBeNull();
  });

  it('valide les entrées et les options sans lancer de moteur', async () => {
    const mag = m.createMagnitude({ bin: 'magnitude-absente-test', env: {} });
    expect(mag.baseUrl).toBe(m.LOCAL_BASE_URL);
    expect(mag.configuredBase({})).toBe(m.LOCAL_BASE_URL);
    expect(mag.configuredBase({ baseUrl: 'https://magnitude.test/inference/v1' })).toBe(
      'https://magnitude.test/inference/v1',
    );
    expect(
      mag.configuredBase({
        baseUrl: 'https://api.test/v1',
        magnitudeBaseUrl: 'http://127.0.0.1:10100/inference/v1',
      }),
    ).toBe('http://127.0.0.1:10100/inference/v1');
    expect(mag.effectiveBaseKey({})).toBe(m.LOCAL_API_KEY);
    expect(
      mag.effectiveBaseKey(
        { baseUrl: 'https://mag.test/inference/v1', magnitudeRemoteKey: 'sk-distante' },
        'https://mag.test/inference/v1',
      ),
    ).toBe('sk-distante');
    expect(
      mag.effectiveBaseKey(
        { baseUrl: 'https://api.test/v1', apiKey: 'sk-principale' },
        'https://api.test/v1',
      ),
    ).toBe('sk-principale');

    expect(() => mag.modelsShow('')).toThrow(/invalide/i);
    expect(() => mag.modelsShow('-option')).toThrow(/invalide/i);
    expect(() => mag.modelsShow('a'.repeat(201))).toThrow(/invalide/i);
    expect(() => mag.modelsShow('modele;rm')).toThrow(/invalide/i);
    expect(() => mag.modelsShow('ligne\n2')).toThrow(/invalide/i);
    expect(() => mag.modelsSearch('')).toThrow(/invalide/i);
    expect(() => mag.modelsSearch('-drapeau')).toThrow(/invalide/i);
    expect(() => mag.modelsSearch('a'.repeat(121))).toThrow(/invalide/i);
    expect(() => mag.foldersAdd('')).toThrow(/invalide/i);
    expect(() => mag.foldersAdd('-dossier')).toThrow(/invalide/i);
    expect(() => mag.foldersAdd('a'.repeat(501))).toThrow(/invalide/i);
    expect(() => mag.modelsContext('modele', '4095')).toThrow(/Contexte/);
    expect(() => mag.modelsContext('modele', '0')).toThrow(/Contexte/);
    expect(() => mag.modelsContext('modele', '4096x')).toThrow(/Contexte/);
    expect(() => mag.modelsContext('modele', '999999999999999999999')).toThrow(/Contexte/);
    expect(() => mag.modelsDrafter('modele', '')).toThrow(/invalide/i);
    expect(() => mag.modelsDrafter('modele', '-rf')).toThrow(/invalide/i);
    expect(() => mag.modelsDrafter('modele', 'x'.repeat(501))).toThrow(/invalide/i);
    expect(() => mag.modelsDrafter('modele', 'a\nb')).toThrow(/invalide/i);
    await expect(mag.updatePin('1.3')).rejects.toThrow(/Version/);
    await expect(mag.updatePin('1.3.0; rm')).rejects.toThrow(/Version/);
    await expect(mag.updatePin('')).rejects.toThrow();
    await expect(mag.updatePin('1.3.0')).rejects.toThrow();
    await expect(mag.updatePin('1.2.3-rc.1')).rejects.toThrow();

    expect(() => mag.memorySet({ ramMax: '-4G' })).toThrow(/invalide/i);
    expect(() => mag.memorySet(null)).toThrow(/limite mémoire/i);
    expect(() => mag.memorySet({ inconnu: 'x' })).toThrow(/invalide/i);
    expect(() => mag.memorySet({ ramMax: '1G', device: '1' })).toThrow(/--device/);
    await expect(
      mag.memorySet({ ramMax: '1G', ramReserve: '2G', vramMax: '4G', vramReserve: '1G' }),
    ).rejects.toThrow();
    await expect(mag.memorySet({ ramMax: '1G', inconnu: undefined })).rejects.toThrow();
    expect(() => mag.memorySet({ vramMax: '4G', device: '1; rm' })).toThrow(/invalide/i);
    expect(() => mag.devicesSet(null)).toThrow(/invalide/i);
    expect(() => mag.devicesSet({ selection: [] })).toThrow(/au moins/);
    expect(() => mag.devicesSet('auto; rm')).toThrow(/invalide/i);
    expect(() => mag.devicesSet('1 x')).toThrow(/invalide/i);
    expect(() => mag.modelsToggle('modele', 'autre')).toThrow(/invalide/i);
    expect(() => mag.foldersToggle('dossier', 'autre')).toThrow(/invalide/i);

    await expect(mag.runCli(['mauvais\nargument'])).rejects.toThrow(/Argument/);
    const badBin = m.createMagnitude({ bin: 'magnitude\ninvalide', env: {} });
    const badResult = await badBin.runCli(['--version'], { quiet: true });
    expect(badResult.ok).toBe(false);
    const cmdOnWindows = m.createMagnitude({ bin: 'magnitude.cmd', env: {} });
    const cmdResult = await cmdOnWindows.runCli(['--version'], { quiet: true });
    if (process.platform === 'win32') {
      expect(cmdResult.error).toMatch(/\.cmd/);
    }
    await expect(mag.installed()).resolves.toBe(false);
    await expect(mag.modelsContext('modele', '24k')).rejects.toThrow();
    await expect(mag.modelsContext('modele', '1m')).rejects.toThrow();
    await expect(mag.modelsDrafter('modele', 'built-in')).rejects.toThrow();
    await expect(mag.devicesSet({ selection: 'auto' })).rejects.toThrow();
    await expect(mag.devicesSet('1,2')).rejects.toThrow();
    await expect(mag.memorySet({ ramReserve: '512M', vramMax: '4G', device: '0' })).rejects.toThrow();
    await expect(mag.memorySet({ ramMax: 'auto', vramReserve: 'auto' })).rejects.toThrow();
    await expect(mag.modelsToggle('modele', 'enable')).rejects.toThrow();
    await expect(mag.foldersToggle('dossier', 'disable')).rejects.toThrow();
  });
});
