import type {
  MemoryBankModel,
  MemoryBankModelInput,
  MemoryBankRecall,
  MemoryBankReflection,
  MemoryBankStatus,
} from './types-memory-bank';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface MemoryBankBridge {
  status: (payload?: { bankId?: string }) => Promise<Envelope<MemoryBankStatus>>;
  recall: (payload: { query: string; bankId?: string; limit?: number; since?: string; until?: string }) => Promise<Envelope<MemoryBankRecall>>;
  reflect: (payload: { query: string; bankId?: string }) => Promise<Envelope<MemoryBankReflection>>;
  refresh: (payload?: { bankId?: string }) => Promise<Envelope<MemoryBankStatus>>;
  defineModel: (payload: MemoryBankModelInput) => Promise<Envelope<{ ok: boolean; model: MemoryBankModel; status: MemoryBankStatus }>>;
  forget: (payload: { id: string; bankId?: string }) => Promise<Envelope<{ ok: boolean; removed: number }>>;
  setDisposition: (payload: Record<string, unknown>) => Promise<Envelope<{ ok: boolean; disposition: MemoryBankStatus['disposition']; status: MemoryBankStatus }>>;
}

export function createMemoryBankApi(
  bridge: () => { memoryBank: MemoryBankBridge },
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    status: (payload?: { bankId?: string }) => unwrap(bridge().memoryBank.status(payload)),
    recall: (payload: { query: string; bankId?: string; limit?: number; since?: string; until?: string }) => unwrap(bridge().memoryBank.recall(payload)),
    reflect: (payload: { query: string; bankId?: string }) => unwrap(bridge().memoryBank.reflect(payload)),
    refresh: (payload?: { bankId?: string }) => unwrap(bridge().memoryBank.refresh(payload)),
    defineModel: (payload: MemoryBankModelInput) => unwrap(bridge().memoryBank.defineModel(payload)),
    forget: (payload: { id: string; bankId?: string }) => unwrap(bridge().memoryBank.forget(payload)),
    setDisposition: (payload: Record<string, unknown>) => unwrap(bridge().memoryBank.setDisposition(payload)),
  };
}
