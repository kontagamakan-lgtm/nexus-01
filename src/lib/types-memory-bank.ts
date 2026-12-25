export type MemoryBankMemoryType = 'world' | 'experience';

export interface MemoryBankEvidence {
  memoryId: string;
  quote: string;
  at: string;
  outcome?: string;
}

export interface MemoryBankObservation {
  id: string;
  topic: string;
  topicKey: string;
  kind: MemoryBankMemoryType;
  statement: string;
  proofCount: number;
  support: number;
  contradict: number;
  confidence: number;
  evidence: MemoryBankEvidence[];
  createdAt: string;
  updatedAt: string;
}

export interface MemoryBankModel {
  id: string;
  name: string;
  question: string;
  answer: string;
  sources: number;
  default: boolean;
  updatedAt: string;
}

export interface MemoryBankDisposition {
  skepticism: number;
  literalism: number;
  empathy: number;
}

export interface MemoryBankSummary {
  id: string;
  name: string;
  memories: number;
  observations: number;
  models: number;
}

export interface MemoryBankMemory {
  id: string;
  type: MemoryBankMemoryType;
  content: string;
  context: string;
  topic: string;
  timestamp: string;
  metadata: Record<string, string | number | boolean>;
  redacted: boolean;
  score?: number;
}

export interface MemoryBankStatus {
  bankId: string;
  name: string;
  context: string;
  disposition: MemoryBankDisposition;
  banks: MemoryBankSummary[];
  memoryCount: number;
  observations: MemoryBankObservation[];
  models: MemoryBankModel[];
  recent: MemoryBankMemory[];
  limits: { memories: number; observations: number; models: number };
  redacted: number;
}

export interface MemoryBankRecall {
  bankId: string;
  query: string;
  memories: MemoryBankMemory[];
  observations: MemoryBankObservation[];
  models: MemoryBankModel[];
  totals: { memories: number; observations: number; models: number };
}

export interface MemoryBankReflection {
  bankId: string;
  query: string;
  answer: string;
  confidence: number;
  evidence: MemoryBankEvidence[];
  traits: MemoryBankDisposition;
}

export interface MemoryBankModelInput {
  bankId?: string;
  name?: string;
  question: string;
}
