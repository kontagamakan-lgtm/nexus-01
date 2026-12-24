import type { ChatAttachment, ChatMessage } from './types';
import type { ChatConversationSummary, ChatSendOptions } from './types-chat';

type Envelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

export interface ChatBridge {
  list: (options?: { conversationId?: string }) => Promise<Envelope<ChatMessage[]>>;
  conversations: () => Promise<Envelope<ChatConversationSummary[]>>;
  archive: (options: { conversationId: string }) => Promise<Envelope<{ ok: boolean; archived: boolean }>>;
  unarchive: (options: { conversationId: string }) => Promise<Envelope<{ ok: boolean; archived: boolean }>>;
  pickAttachment: (kind: 'file' | 'folder') => Promise<Envelope<{ canceled?: boolean; attachments?: ChatAttachment[] }>>;
  send: (message: string, runId: string, options?: ChatSendOptions) => Promise<Envelope<unknown>>;
  clear: (options?: { conversationId?: string }) => Promise<Envelope<{ ok: boolean }>>;
  onDropAttachments: (callback: (result: { canceled?: boolean; attachments?: ChatAttachment[]; error?: string }) => void) => () => void;
}

export function createChatApi(
  bridge: () => { chat: ChatBridge },
  unwrap: <T>(pending: Promise<Envelope<T>>) => Promise<T>,
) {
  return {
    list: (options?: { conversationId?: string }) => unwrap(bridge().chat.list(options)),
    conversations: () => unwrap(bridge().chat.conversations()),
    archive: (options: { conversationId: string }) => unwrap(bridge().chat.archive(options)),
    unarchive: (options: { conversationId: string }) => unwrap(bridge().chat.unarchive(options)),
    pickAttachment: (kind: 'file' | 'folder') => unwrap(bridge().chat.pickAttachment(kind)),
    send: (message: string, runId: string, options?: ChatSendOptions) =>
      unwrap(bridge().chat.send(message, runId, options)),
    clear: (options?: { conversationId?: string }) => unwrap(bridge().chat.clear(options)),
    onDropAttachments: (callback: (result: { canceled?: boolean; attachments?: ChatAttachment[]; error?: string }) => void) =>
      bridge().chat.onDropAttachments(callback),
  };
}
