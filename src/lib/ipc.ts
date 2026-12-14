import type {
  AppInfo,
  BackupFile,
  ChatMessage,
  ConnectionTest,
  EventRow,
  ExportResult,
  MemoryStatus,
  ModelRow,
  RestoreBackupResult,
  RunResult,
  SettingsPatch,
  SettingsView,
  SetupModelPreset,
  StatsPayload,
  StreamDelta,
  TaskRow,
} from './types';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export class ApiError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

async function unwrap<T>(pending: Promise<Envelope<T>>): Promise<T> {
  let result: Envelope<T>;
  try {
    result = await pending;
  } catch {
    throw new ApiError('IPC', "Le noyau de l'application ne répond pas.");
  }
  if (!result || typeof result !== 'object') {
    throw new ApiError('IPC', "Réponse invalide du noyau de l'application.");
  }
  if (!result.ok) {
    throw new ApiError(result.error.code, result.error.message);
  }
  return result.data;
}

interface NexusBridge {
  app: {
    info: () => Promise<Envelope<AppInfo>>;
    openLog: () => Promise<Envelope<boolean>>;
    exportData: () => Promise<Envelope<ExportResult>>;
    wipeData: () => Promise<Envelope<{ ok: boolean }>>;
    importData: () => Promise<
      Envelope<{ canceled?: boolean; file?: string; models?: number; tasks?: number; skipped?: number }>
    >;
    listBackups: () => Promise<Envelope<BackupFile[]>>;
    restoreBackup: (file: string) => Promise<Envelope<RestoreBackupResult>>;
    logError: (message: string, stack?: string) => Promise<Envelope<boolean>>;
  };
  stats: { get: () => Promise<Envelope<StatsPayload>> };
  settings: {
    get: () => Promise<Envelope<SettingsView>>;
    save: (patch: SettingsPatch) => Promise<Envelope<SettingsView>>;
    clearKey: () => Promise<Envelope<SettingsView>>;
    test: (payload: { baseUrl?: string; apiKey?: string }) => Promise<Envelope<ConnectionTest>>;
    completeSetup: (payload: {
      settings: SettingsPatch;
      models: SetupModelPreset[];
    }) => Promise<Envelope<{ settings: SettingsView; models: ModelRow[] }>>;
  };
  models: {
    list: () => Promise<Envelope<ModelRow[]>>;
    create: (input: Partial<ModelRow>) => Promise<Envelope<ModelRow>>;
    update: (id: string, patch: Partial<ModelRow>) => Promise<Envelope<ModelRow>>;
    remove: (id: string) => Promise<Envelope<{ ok: boolean }>>;
  };
  tasks: {
    list: () => Promise<Envelope<TaskRow[]>>;
    run: (prompt: string, runId: string) => Promise<Envelope<RunResult>>;
  };
  run: {
    cancel: (runId: string) => Promise<Envelope<{ ok: boolean }>>;
  };
  chat: {
    list: () => Promise<Envelope<ChatMessage[]>>;
    send: (message: string, runId: string) => Promise<Envelope<unknown>>;
    clear: () => Promise<Envelope<{ ok: boolean }>>;
  };
  memory: {
    status: () => Promise<Envelope<MemoryStatus>>;
    install: () => Promise<Envelope<{ ok: boolean; installed: boolean; error?: string }>>;
    choose: () => Promise<Envelope<{ canceled: boolean }>>;
    enable: (vault?: string) => Promise<Envelope<MemoryStatus>>;
    disable: () => Promise<Envelope<MemoryStatus>>;
    open: () => Promise<Envelope<{ ok: boolean; vault: string }>>;
  };
  stream: {
    onDelta: (callback: (delta: StreamDelta) => void) => () => void;
  };
  evolve: {
    run: () => Promise<Envelope<{
      generation: number;
      fitness: number;
      events: EventRow[];
      genome: Record<string, unknown>;
    }>>;
  };
}

declare global {
  interface Window {
    nexus?: NexusBridge;
  }
}

export const hasBridge = typeof window !== 'undefined' && typeof window.nexus === 'object';

function bridge(): NexusBridge {
  if (!window.nexus) {
    throw new ApiError('NO_BRIDGE', "L'interface Windows n'est pas disponible.");
  }
  return window.nexus;
}

export const api = {
  app: {
    info: () => unwrap(bridge().app.info()),
    openLog: () => unwrap(bridge().app.openLog()),
    exportData: () => unwrap(bridge().app.exportData()),
    wipeData: () => unwrap(bridge().app.wipeData()),
    importData: () => unwrap(bridge().app.importData()),
    listBackups: () => unwrap(bridge().app.listBackups()),
    restoreBackup: (file: string) => unwrap(bridge().app.restoreBackup(file)),
    logError: (message: string, stack?: string) =>
      unwrap(bridge().app.logError(message, stack)),
  },
  stats: {
    get: () => unwrap(bridge().stats.get()),
  },
  settings: {
    get: () => unwrap(bridge().settings.get()),
    save: (patch: SettingsPatch) => unwrap(bridge().settings.save(patch)),
    clearKey: () => unwrap(bridge().settings.clearKey()),
    test: (payload: { baseUrl?: string; apiKey?: string }) =>
      unwrap(bridge().settings.test(payload)),
    completeSetup: (payload: { settings: SettingsPatch; models: SetupModelPreset[] }) =>
      unwrap(bridge().settings.completeSetup(payload)),
  },
  models: {
    list: () => unwrap(bridge().models.list()),
    create: (input: Partial<ModelRow>) => unwrap(bridge().models.create(input)),
    update: (id: string, patch: Partial<ModelRow>) =>
      unwrap(bridge().models.update(id, patch)),
    remove: (id: string) => unwrap(bridge().models.remove(id)),
  },
  tasks: {
    list: () => unwrap(bridge().tasks.list()),
    run: (prompt: string, runId: string) => unwrap(bridge().tasks.run(prompt, runId)),
  },
  run: {
    cancel: (runId: string) => unwrap(bridge().run.cancel(runId)),
  },
  chat: {
    list: () => unwrap(bridge().chat.list()),
    send: (message: string, runId: string) => unwrap(bridge().chat.send(message, runId)),
    clear: () => unwrap(bridge().chat.clear()),
  },
  memory: {
    status: () => unwrap(bridge().memory.status()),
    install: () => unwrap(bridge().memory.install()),
    choose: () => unwrap(bridge().memory.choose()),
    enable: (vault?: string) => unwrap(bridge().memory.enable(vault)),
    disable: () => unwrap(bridge().memory.disable()),
    open: () => unwrap(bridge().memory.open()),
  },
  stream: {
    onDelta: (callback: (delta: StreamDelta) => void) => bridge().stream.onDelta(callback),
  },
  evolve: {
    run: () => unwrap(bridge().evolve.run()),
  },
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Erreur inconnue.';
}
