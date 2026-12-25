import type { ChatAttachment } from '../../lib/types';

export function monotonicNow(): number {
  return Date.now();
}

export const SUGGESTIONS = [
  'Comment choisis-tu la meilleure réponse ?',
  'Explique-moi le rôle du poids dans la sélection',
  'Écris une fonction qui inverse une chaîne',
];

export const MAX_CHAT_ATTACHMENTS = 10;

export function mergeAttachmentList(current: ChatAttachment[], incoming: ChatAttachment[]) {
  const next = [...current];
  let skipped = 0;
  for (const item of incoming) {
    if (!item?.id || next.some((row) => row.id === item.id || (item.path && row.path === item.path))) continue;
    if (next.length >= MAX_CHAT_ATTACHMENTS) {
      skipped += 1;
      continue;
    }
    next.push(item);
  }
  return { attachments: next, added: next.length > current.length, skipped };
}
