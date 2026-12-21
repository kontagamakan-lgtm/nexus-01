export type AffineBlockType =
  | 'paragraph'
  | 'heading'
  | 'list'
  | 'ordered'
  | 'code'
  | 'callout'
  | 'quote'
  | 'latex'
  | 'table'
  | 'image'
  | 'divider';

export interface AffineDocBlock {
  id: string;
  type: AffineBlockType;
  text: string;
  language?: string;
}

export interface AffineDoc {
  id: string;
  title: string;
  blocks: AffineDocBlock[];
  createdAt: string;
  updatedAt: string;
}

export interface AffineDocMeta {
  id: string;
  title: string;
  blocks: number;
  createdAt: string;
  updatedAt: string;
}

export interface AffineDocsList {
  documents: AffineDocMeta[];
  limits: { maxDocs: number; maxBlocks: number; maxTitle: number; maxBlockText: number; maxTotalText: number };
}

export interface AffineDocInput {
  id?: string;
  title?: string;
  blocks?: Array<Partial<AffineDocBlock> & { type: AffineBlockType; text: string }>;
}
