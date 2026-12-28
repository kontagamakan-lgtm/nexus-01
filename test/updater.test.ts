/* eslint-disable @typescript-eslint/no-explicit-any */
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { createUpdater, friendlyError } = require('../electron/updater.cjs') as any;

class FakeUpdater extends EventEmitter {
  autoDownload = true;
  autoInstallOnAppQuit = true;
  allowPrerelease = true;
  disableDifferentialDownload = false;
  forceDevUpdateConfig = false;
  logger: any = null;
  checkForUpdates = vi.fn(async () => {
    this.emit('checking-for-update');
    this.emit('update-available', {
      version: '1.2.2',
      releaseName: 'NEXUS-01 1.2.2',
      releaseDate: '2026-12-27T21:17:29.000Z',
      releaseNotes: '<p>Notes de version</p>',
    });
    return {};
  });
  downloadUpdate = vi.fn(async () => {
    this.emit('download-progress', { percent: 50, transferred: 50, total: 100, bytesPerSecond: 10 });
    this.emit('download-progress', { percent: 100, transferred: 100, total: 100, bytesPerSecond: 20 });
    this.emit('update-downloaded', { version: '1.2.2' });
    return [];
  });
  quitAndInstall = vi.fn();
}

function makeHarness(overrides: Record<string, any> = {}) {
  const updater = new FakeUpdater();
  const app = { getVersion: () => '1.2.1', isPackaged: true, ...(overrides.app || {}) };
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const broadcasts: any[] = [];
  const onBeforeInstall = vi.fn(async () => {});
  const service = createUpdater({
    app,
    log,
    broadcast: (channel: string, payload: any) => broadcasts.push({ channel, payload }),
    onBeforeInstall,
    autoUpdater: overrides.noUpdater ? null : updater,
    startupDelayMs: overrides.startupDelayMs,
  });
  if (overrides.startupDelayMs === undefined) service.dispose();
  return { updater, app, log, broadcasts, onBeforeInstall, service };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('mise à jour automatique electron-updater', () => {
  it('vérifie latest.yml au démarrage sans télécharger ni installer', async () => {
    vi.useFakeTimers();
    const { updater, service, broadcasts } = makeHarness({ startupDelayMs: 5000 });
    expect(service.status()).toMatchObject({ state: 'idle', currentVersion: '1.2.1', availableVersion: '' });

    service.start();
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    await Promise.resolve();

    expect(updater.checkForUpdates).toHaveBeenCalledTimes(1);
    expect(updater.autoDownload).toBe(false);
    expect(updater.autoInstallOnAppQuit).toBe(false);
    expect(updater.allowPrerelease).toBe(false);
    expect(updater.disableDifferentialDownload).toBe(true);
    expect(updater.downloadUpdate).not.toHaveBeenCalled();
    expect(updater.quitAndInstall).not.toHaveBeenCalled();

    const status = service.status();
    expect(status).toMatchObject({
      state: 'available',
      currentVersion: '1.2.1',
      availableVersion: '1.2.2',
      releaseName: 'NEXUS-01 1.2.2',
      releaseNotes: 'Notes de version',
      percent: 0,
      canDownload: true,
      canInstall: false,
      canCheck: true,
    });
    expect(status.lastCheckAt).toMatch(/^2026-|^20/);
    expect(broadcasts.some((row) => row.channel === 'updater:state' && row.payload.state === 'available')).toBe(true);
  });

  it('télécharge puis installe seulement après accord explicite', async () => {
    const { updater, service, onBeforeInstall } = makeHarness();
    await service.check({ manual: true });
    expect(service.status().state).toBe('available');

    const downloading = await service.download();
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
    expect(downloading).toMatchObject({
      state: 'downloaded',
      availableVersion: '1.2.2',
      percent: 100,
      transferred: 100,
      total: 100,
      canInstall: true,
      canDownload: false,
    });
    expect(updater.quitAndInstall).not.toHaveBeenCalled();

    const installed = await service.install();
    expect(onBeforeInstall).toHaveBeenCalledTimes(1);
    expect(updater.quitAndInstall).toHaveBeenCalledWith(true, true);
    expect(installed.state).toBe('installing');
  });

  it('refuse l’installation sans téléchargement préalable', async () => {
    const { updater, service } = makeHarness();
    await service.check({ manual: true });
    await expect(service.install()).rejects.toMatchObject({ code: 'UPDATE_NOT_READY' });
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
  });

  it('reste désactivé hors application installée', async () => {
    const { updater, service } = makeHarness({ app: { isPackaged: false }, noUpdater: true });
    expect(service.status()).toMatchObject({ state: 'disabled', canCheck: false });
    await service.check({ manual: true });
    expect(updater.checkForUpdates).not.toHaveBeenCalled();
  });

  it('traduit les erreurs réseau et de latest.yml sans lever d’exception', async () => {
    const { updater, service } = makeHarness();
    updater.checkForUpdates.mockRejectedValueOnce(
      new Error('HttpError: 404 Not Found for https://github.com/owner/repo/releases/download/v1.2.2/latest.yml'),
    );
    const status = await service.check({ manual: true });
    expect(status.state).toBe('error');
    expect(status.lastError).toContain('latest.yml absent');

    updater.checkForUpdates.mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND github.com'));
    const offline = await service.check({ manual: true });
    expect(offline.state).toBe('error');
    expect(offline.lastError).toContain('connexion Internet');

    updater.checkForUpdates.mockRejectedValueOnce(new Error('sha512 checksum mismatch'));
    const badHash = await service.check({ manual: true });
    expect(badHash.lastError).toContain('sha512');

    expect(friendlyError(new Error('HttpError: 404'))).toContain('latest.yml');
  });

  it('gère un téléchargement en échec puis permet de réessayer', async () => {
    const { updater, service } = makeHarness();
    await service.check({ manual: true });
    updater.downloadUpdate.mockImplementationOnce(async () => {
      updater.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'));
      throw new Error('net::ERR_INTERNET_DISCONNECTED');
    });
    const failed = await service.download();
    expect(failed.state).toBe('error');
    expect(failed.lastError).toContain('connexion Internet');
    expect(updater.quitAndInstall).not.toHaveBeenCalled();

    await service.check({ manual: true });
    const retried = await service.download();
    expect(retried.state).toBe('downloaded');
  });
});
