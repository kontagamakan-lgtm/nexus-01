import { useCallback, useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import ChatConversation from '../components/chat/ChatConversation';
import { api } from '../lib/ipc';
import { newId } from '../lib/id';

type ChatTab = { id: string; title: string };

const DEFAULT_TAB: ChatTab = { id: 'main', title: 'Conversation principale' };

export default function Chat() {
  const [tabs, setTabs] = useState<ChatTab[]>([DEFAULT_TAB]);
  const [activeId, setActiveId] = useState('main');

  const setTitle = useCallback((id: string, title: string) => {
    setTabs((current) =>
      current.map((tab) => (tab.id === id && tab.title !== title ? { ...tab, title } : tab)),
    );
  }, []);

  useEffect(() => {
    let alive = true;
    const loadTabs = async () => {
      try {
        const list = await api.chat.conversations();
        if (!alive || !Array.isArray(list)) return;
        setTabs((current) => {
          const next = current.map((tab) => ({ ...tab }));
          for (const row of list) {
            if (!row || typeof row.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(row.id)) continue;
            const title =
              typeof row.title === 'string' && row.title.trim()
                ? row.title.trim().slice(0, 60)
                : 'Conversation';
            const found = next.find((tab) => tab.id === row.id);
            if (found) {
              if (found.title === 'Conversation principale' || found.title === 'Sans titre') found.title = title;
            } else {
              next.push({ id: row.id, title });
            }
          }
          return next;
        });
      } catch {
        // Le chat principal reste disponible si la liste des conversations échoue.
      }
    };
    void loadTabs();
    return () => {
      alive = false;
    };
  }, []);

  const createTab = () => {
    const id = `conv-${newId()}`;
    setTabs((current) => [...current, { id, title: 'Sans titre' }]);
    setActiveId(id);
  };

  const closeTab = (id: string) => {
    if (tabs.length <= 1) return;
    const index = tabs.findIndex((tab) => tab.id === id);
    const next = tabs.filter((tab) => tab.id !== id);
    setTabs(next);
    if (activeId === id) setActiveId((next[Math.max(0, index - 1)] || next[0]).id);
  };

  return (
    <div className="flex h-[calc(100dvh-11rem)] min-h-[480px] flex-col gap-2 overflow-hidden">
      <div
        role="tablist"
        aria-label="Conversations ouvertes"
        className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-line bg-panel px-2 py-1.5"
      >
        {tabs.map((tab) => {
          const selected = tab.id === activeId;
          return (
            <div
              key={tab.id}
              className={`flex shrink-0 items-center rounded-lg border ${
                selected ? 'border-neon/50 bg-neon/10' : 'border-line bg-panel-2'
              }`}
            >
              <button
                type="button"
                role="tab"
                id={`chat-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`chat-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveId(tab.id)}
                className={`max-w-[14rem] truncate px-3 py-1.5 text-xs font-semibold transition ${
                  selected ? 'text-neon' : 'text-ink-dim hover:text-ink'
                }`}
              >
                {tab.title}
              </button>
              {tabs.length > 1 && (
                <button
                  type="button"
                  aria-label={`Fermer l’onglet ${tab.title}`}
                  onClick={() => closeTab(tab.id)}
                  className="mr-1 rounded p-1 text-ink-dim transition hover:bg-void/40 hover:text-rose-300"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={createTab}
          className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neon/40 bg-neon/[0.06] px-2.5 py-1.5 text-xs font-semibold text-neon transition hover:bg-neon/10"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Nouvelle conversation
        </button>
      </div>
      <div className="min-h-0 flex-1">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            id={`chat-panel-${tab.id}`}
            role="tabpanel"
            aria-labelledby={`chat-tab-${tab.id}`}
            hidden={tab.id !== activeId}
            className="h-full min-h-0"
          >
            <ChatConversation conversationId={tab.id} onTitle={setTitle} />
          </div>
        ))}
      </div>
    </div>
  );
}
