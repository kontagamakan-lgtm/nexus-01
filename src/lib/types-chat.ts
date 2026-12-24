export interface ChatConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
  messageCount: number;
  archived: boolean;
}

export interface ChatSendOptions {
  comparison3d?: boolean;
  skillId?: string;
  modelId?: string;
  attachmentIds?: string[];
  conversationId?: string;
}
