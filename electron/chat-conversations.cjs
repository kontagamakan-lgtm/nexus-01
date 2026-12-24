/** Filtrage et résumé des conversations stockées dans la liste plate des messages. */
const DEFAULT_CONVERSATION = 'main';
const MAX_CONVERSATIONS = 40;

function conversationOf(message) {
  return typeof message?.conversation_id === 'string' && message.conversation_id.trim()
    ? message.conversation_id.trim()
    : DEFAULT_CONVERSATION;
}

function listChat(messages, limit = 200, conversationId) {
  const id = typeof conversationId === 'string' && conversationId.trim() ? conversationId.trim() : '';
  const rows = id ? messages.filter((message) => conversationOf(message) === id) : messages;
  return rows.slice(-limit);
}

function clearChat(messages, conversationId) {
  const id = typeof conversationId === 'string' && conversationId.trim() ? conversationId.trim() : '';
  return id ? messages.filter((message) => conversationOf(message) !== id) : [];
}

function summarize(messages) {
  const map = new Map();
  for (const message of messages) {
    const id = conversationOf(message);
    const row = map.get(id) || { id, title: '', updatedAt: '', messageCount: 0 };
    row.messageCount += 1;
    const content = typeof message?.content === 'string' ? message.content.replace(/\s+/g, ' ').trim() : '';
    if (!row.title && message?.role === 'user' && content) row.title = content.slice(0, 60);
    const at = typeof message?.created_at === 'string' ? message.created_at : '';
    if (at > row.updatedAt) row.updatedAt = at;
    map.set(id, row);
  }
  return [...map.values()]
    .map((row) => ({ ...row, title: row.title || 'Conversation' }))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .slice(0, MAX_CONVERSATIONS);
}

module.exports = {
  DEFAULT_CONVERSATION,
  MAX_CONVERSATIONS,
  conversationOf,
  listChat,
  clearChat,
  summarize,
};
