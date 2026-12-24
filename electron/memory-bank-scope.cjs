/** Isole les échanges de chat par conversation avant de construire le contexte du prompt. */
function scopeForConversation(bank, conversationId) {
  const wanted = typeof conversationId === 'string' ? conversationId.trim() : '';
  const ownerOf = (memory) => {
    const owner = memory?.metadata?.conversationId;
    return typeof owner === 'string' && owner.trim() ? owner.trim() : 'main';
  };
  const all = new Map((bank.memories || []).map((memory) => [memory.id, memory]));
  const memories = (bank.memories || []).filter(
    (memory) => memory.metadata?.kind !== 'chat' || (Boolean(wanted) && ownerOf(memory) === wanted),
  );
  const observations = (bank.observations || []).filter((observation) => {
    const evidence = Array.isArray(observation.evidence) ? observation.evidence : [];
    const chats = evidence
      .map((row) => all.get(row.memoryId))
      .filter((memory) => memory?.metadata?.kind === 'chat');
    if (chats.length === 0) return true;
    return Boolean(wanted) && chats.every((memory) => ownerOf(memory) === wanted);
  });
  return {
    ...bank,
    memories,
    observations,
    models: (bank.models || []).map((model) => ({ ...model })),
  };
}

module.exports = { scopeForConversation };
