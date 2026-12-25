/** Filtrage et résumé des conversations stockées dans la liste plate des messages. */
const { ValidationError } = require('./errors.cjs');
const DEFAULT_CONVERSATION = 'main';
const MAX_CONVERSATIONS = 40;
const MAX_ARCHIVED = 200;
const CONVERSATION_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function normalizeId(value) {
  const id = typeof value === 'string' ? value.trim() : '';
  return CONVERSATION_ID_PATTERN.test(id) ? id : '';
}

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

function normalizeArchived(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value) {
    const id = normalizeId(item);
    if (!id || id === DEFAULT_CONVERSATION || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX_ARCHIVED) break;
  }
  return out;
}

function withArchived(archivedIds, conversationId, archived) {
  const id = normalizeId(conversationId);
  const current = normalizeArchived(archivedIds).filter((item) => item !== id);
  if (archived && id && id !== DEFAULT_CONVERSATION) current.push(id);
  return current.slice(-MAX_ARCHIVED);
}

function afterClear(archivedIds, conversationId) {
  const raw = typeof conversationId === 'string' ? conversationId.trim() : '';
  if (!raw) return [];
  const id = normalizeId(raw);
  return id ? withArchived(archivedIds, id, false) : normalizeArchived(archivedIds);
}

function summarize(messages, archivedIds = []) {
  const archived = new Set(normalizeArchived(archivedIds));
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
    .map((row) => ({ ...row, title: row.title || 'Conversation', archived: archived.has(row.id) }))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .slice(0, MAX_CONVERSATIONS);
}

function setArchived(state, conversationId, archived, save) {
  const id = normalizeId(conversationId);
  if (!id) throw new ValidationError('Identifiant de conversation invalide.');
  if (archived && id === DEFAULT_CONVERSATION) {
    throw new ValidationError('Conversation principale non archivable.');
  }
  if (archived && !state.chat.some((message) => conversationOf(message) === id)) {
    throw new ValidationError('Conversation introuvable.');
  }
  state.archivedChats = withArchived(state.archivedChats, id, archived);
  save();
  return { ok: true, archived, conversationId: id };
}

module.exports = {
  DEFAULT_CONVERSATION,
  MAX_CONVERSATIONS,
  MAX_ARCHIVED,
  conversationOf,
  normalizeId,
  normalizeArchived,
  withArchived,
  afterClear,
  listChat,
  clearChat,
  summarize,
  setArchived,
};
