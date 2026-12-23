import type {
  FreefallEmergencyResult,
  FreefallModelCapabilities,
  FreefallPackCatalog,
  FreefallPackImportResult,
  FreefallRoutinesList,
  FreefallScenarioResult,
  FreefallSiteNotesList,
  FreefallSiteNoteEntry,
  FreefallVoiceHealthResult,
  FreefallVoiceResult,
  FreefallVoiceSynthesisResult,
} from './types-freefall';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface FreefallBridge {
  freefall: {
    list: () => Promise<Envelope<FreefallPackCatalog>>;
    importItems: (items?: string[], allowRepin?: boolean) => Promise<Envelope<FreefallPackImportResult>>;
    addScenarios: () => Promise<Envelope<FreefallScenarioResult>>;
    emergencyStop: (source?: string) => Promise<Envelope<FreefallEmergencyResult>>;
    routinesList: () => Promise<Envelope<FreefallRoutinesList>>;
    routineSave: (payload: { id: string; confirm: boolean; title?: string; prompt?: string }) => Promise<Envelope<{ routine: unknown }>>;
    routineReplay: (payload: { id: string; confirm: boolean }) => Promise<Envelope<{ ok: boolean; routineId: string; run: unknown }>>;
    routineRemove: (id: string) => Promise<Envelope<{ ok: boolean; id: string }>>;
    siteNotesList: () => Promise<Envelope<FreefallSiteNotesList>>;
    siteNoteSave: (payload: { kind: 'domain' | 'tool'; target: string; notes: string }) => Promise<Envelope<{ entry: FreefallSiteNoteEntry; limits: FreefallSiteNotesList['limits'] }>>;
    siteNoteRemove: (payload: { kind: 'domain' | 'tool'; target: string }) => Promise<Envelope<{ ok: boolean; id: string }>>;
    voiceTranscribe: (payload: { audioBase64: string; mime?: string; language?: string }) => Promise<Envelope<FreefallVoiceResult>>;
    voiceSynthesize: (payload: { text: string }) => Promise<Envelope<FreefallVoiceSynthesisResult>>;
    voiceChatterboxHealth: (payload?: { url?: string }) => Promise<Envelope<FreefallVoiceHealthResult>>;
    modelCapabilities: () => Promise<Envelope<FreefallModelCapabilities>>;
    markTiming: (payload: { runId: string; ms: number }) => Promise<Envelope<{ ok: boolean; ms: number }>>;
  };
}

export function createFreefallApi(
  bridge: () => FreefallBridge,
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    freefall: {
      list: () => unwrap(bridge().freefall.list()),
      importItems: (items?: string[], allowRepin?: boolean) => unwrap(bridge().freefall.importItems(items, allowRepin)),
      addScenarios: () => unwrap(bridge().freefall.addScenarios()),
      emergencyStop: (source?: string) => unwrap(bridge().freefall.emergencyStop(source)),
      routinesList: () => unwrap(bridge().freefall.routinesList()),
      routineSave: (payload: { id: string; confirm: boolean; title?: string; prompt?: string }) => unwrap(bridge().freefall.routineSave(payload)),
      routineReplay: (payload: { id: string; confirm: boolean }) => unwrap(bridge().freefall.routineReplay(payload)),
      routineRemove: (id: string) => unwrap(bridge().freefall.routineRemove(id)),
      siteNotesList: () => unwrap(bridge().freefall.siteNotesList()),
      siteNoteSave: (payload: { kind: 'domain' | 'tool'; target: string; notes: string }) => unwrap(bridge().freefall.siteNoteSave(payload)),
      siteNoteRemove: (payload: { kind: 'domain' | 'tool'; target: string }) => unwrap(bridge().freefall.siteNoteRemove(payload)),
      voiceTranscribe: (payload: { audioBase64: string; mime?: string; language?: string }) => unwrap(bridge().freefall.voiceTranscribe(payload)),
      voiceSynthesize: (payload: { text: string }) => unwrap(bridge().freefall.voiceSynthesize(payload)),
      voiceChatterboxHealth: (payload?: { url?: string }) => unwrap(bridge().freefall.voiceChatterboxHealth(payload)),
      modelCapabilities: () => unwrap(bridge().freefall.modelCapabilities()),
      markTiming: (payload: { runId: string; ms: number }) => unwrap(bridge().freefall.markTiming(payload)),
    },
  };
}
