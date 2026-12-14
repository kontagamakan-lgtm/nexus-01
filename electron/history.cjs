/** Construit les messages envoyes au modele : consigne, historique borne, question. */
const MAX_HISTORY_MESSAGES = 10;
const MAX_HISTORY_CHARS = 6000;
const MAX_MESSAGE_CHARS = 2000;

function buildChatMessages(stored, message, systemPrompt, options = {}) {
  const maxMessages = options.maxMessages ?? MAX_HISTORY_MESSAGES;
  const maxChars = options.maxChars ?? MAX_HISTORY_CHARS;
  const history = [];
  let chars = 0;

  for (let index = stored.length - 1; index >= 0 && history.length < maxMessages; index -= 1) {
    const row = stored[index];
    if (!row || (row.role !== 'user' && row.role !== 'agent')) continue;
    const content = typeof row.content === 'string' ? row.content.trim() : '';
    if (!content) continue;
    const clipped = content.slice(0, MAX_MESSAGE_CHARS);
    if (chars + clipped.length > maxChars) break;
    chars += clipped.length;
    history.unshift({ role: row.role === 'agent' ? 'assistant' : 'user', content: clipped });
  }

  return [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: message },
  ];
}

module.exports = {
  buildChatMessages,
  MAX_HISTORY_MESSAGES,
  MAX_HISTORY_CHARS,
  MAX_MESSAGE_CHARS,
};
