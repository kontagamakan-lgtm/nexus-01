import { useCallback, useEffect, useState } from 'react';
import { Archive, Plus, X } from 'lucide-react';
import ChatConversation from '../components/chat/ChatConversation';
import { useToast } from '../components/toast-context';
import { api, errorMessage } from '../lib/ipc';
import { newId } from '../lib/id';
import type { ChatConversationSummary } from '../lib/types';

type ChatTab = { id: string; title: string };

const DEFAULT_TAB: ChatTab = { id: 'main', title: 'Conversation principale' };
const OPEN_TABS_KEY = 'nexus:chat-open-tabs';
const MAX_OPEN_TABS = 20;
const CONVERSATION_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

function cleanTitle(value: unknown, fallback: string): string {
  const text = typeof value === 'string' ? value.trim() : '';
  return text ? text.slice(0, 60) : fallback;
}

function readOpenTabs(): ChatTab[] {
  const fallback = [{ ...DEFAULT_TAB }];
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(OPEN_TABS_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    const tabs: ChatTab[] = [{ ...DEFAULT_TAB }];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const row = item as { id?: unknown; title?: unknown };
      if (typeof row.id !== 'string' || row.id === 'main' || !CONVERSATION_ID_PATTERN.test(row.id)) continue;
      if (tabs.some((tab) => tab.id === row.id)) continue;
      tabs.push({ id: row.id, title: cleanTitle(row.title, 'Sans titre') });
      if (tabs.length >= MAX_OPEN_TABS) break;
    }
    return tabs;
  } catch {
    return fallback;
  }
}

function writeOpenTabs(tabs: ChatTab[]) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      OPEN_TABS_KEY,
      JSON.stringify(tabs.filter((tab) => tab.id !== 'main' && CONVERSATION_ID_PATTERN.test(tab.id))),
    );
  } catch {
    // Le chat reste utilisable si le stockage local est indisponible.
  }
}

export default function Chat() {
  const { push } = useToast();
  const [tabs, setTabs] = useState<ChatTab[]>(readOpenTabs);
  const [activeId, setActiveId] = useState('main');
  const [savedConversations, setSavedConversations] = useState<ChatConversationSummary[]>([]);

  useEffect(() => {
    writeOpenTabs(tabs);
  }, [tabs]);

  const setTitle = useCallback((id: string, title: string) => {
    setTabs((current) =>
      current.map((tab) => (tab.id === id && tab.title !== title ? { ...tab, title } : tab)),
    );
  }, []);

  useEffect(() => {
    let alive = true;
    const loadConversations = async () => {
      try {
        const list = await api.chat.conversations();
        if (!alive || !Array.isArray(list)) return;
        const rows: ChatConversationSummary[] = [];
        for (const row of list) {
          if (!row || typeof row.id !== 'string' || !CONVERSATION_ID_PATTERN.test(row.id)) continue;
          rows.push({
            id: row.id,
            title: cleanTitle(row.title, 'Conversation'),
            updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : '',
            messageCount:
              typeof row.messageCount === 'number' && Number.isFinite(row.messageCount)
                ? row.messageCount
                : 0,
            archived: row.archived === true,
          });
        }
        setSavedConversations(rows);
        setTabs((current) =>
          current.map((tab) => {
            const row = rows.find((item) => item.id === tab.id);
            if (!row) return tab;
            if (tab.title === 'Conversation principale' || tab.title === 'Sans titre') {
              return { ...tab, title: row.title };
            }
            return tab;
          }),
        );
      } catch {
        // Le chat principal reste disponible si la liste des conversations échoue.
      }
    };
    void loadConversations();
    return () => {
      alive = false;
    };
  }, []);

  const createTab = () => {
    if (tabs.length >= MAX_OPEN_TABS) return;
    const id = `conv-${newId()}`;
    setTabs((current) => [...current, { id, title: 'Sans titre' }]);
    setActiveId(id);
  };

  const openSavedConversation = (id: string) => {
    if (!CONVERSATION_ID_PATTERN.test(id)) return;
    const row = savedConversations.find((item) => item.id === id);
    setTabs((current) => {
      if (current.some((tab) => tab.id === id)) return current;
      if (current.length >= MAX_OPEN_TABS) return current;
      return [...current, { id, title: row?.title || 'Sans titre' }];
    });
    setActiveId(id);
  };

  const closeTab = (id: string) => {
    if (tabs.length <= 1) return;
    const index = tabs.findIndex((tab) => tab.id === id);
    const next = tabs.filter((tab) => tab.id !== id);
    setTabs(next);
    if (activeId === id) setActiveId((next[Math.max(0, index - 1)] || next[0]).id);
  };

  const archiveConversation = async (id: string) => {
    if (id === 'main' || !CONVERSATION_ID_PATTERN.test(id)) return;
    try {
      await api.chat.archive({ conversationId: id });
      setSavedConversations((current) =>
        current.map((row) => (row.id === id ? { ...row, archived: true } : row)),
      );
      const index = tabs.findIndex((tab) => tab.id === id);
      const next = tabs.filter((tab) => tab.id !== id);
      setTabs(next);
      if (activeId === id) {
        setActiveId((next[Math.max(0, index - 1)] || next[0] || DEFAULT_TAB).id);
      }
      push('Conversation archivée.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const restoreArchivedConversation = async (id: string) => {
    if (!CONVERSATION_ID_PATTERN.test(id)) return;
    if (!tabs.some((tab) => tab.id === id) && tabs.length >= MAX_OPEN_TABS) {
      push('Fermez un onglet avant de désarchiver cette conversation.', 'info');
      return;
    }
    const row = savedConversations.find((item) => item.id === id);
    try {
      await api.chat.unarchive({ conversationId: id });
      setSavedConversations((current) =>
        current.map((item) => (item.id === id ? { ...item, archived: false } : item)),
      );
      setTabs((current) => {
        if (current.some((tab) => tab.id === id)) return current;
        return [...current, { id, title: row?.title || 'Sans titre' }];
      });
      setActiveId(id);
      push('Conversation désarchivée.', 'success');
    } catch (err) {
      push(errorMessage(err), 'error');
    }
  };

  const availableConversations = savedConversations.filter(
    (row) => !row.archived && !tabs.some((tab) => tab.id === row.id),
  );
  const archivedConversations = savedConversations.filter(
    (row) => row.archived && !tabs.some((tab) => tab.id === row.id),
  );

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
              {tab.id !== 'main' && (
                <button
                  type="button"
                  aria-label={`Archiver la conversation ${tab.title}`}
                  title="Archiver la conversation"
                  onClick={() => void archiveConversation(tab.id)}
                  className="rounded p-1 text-ink-dim transition hover:bg-void/40 hover:text-neon"
                >
                  <Archive className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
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
        <label htmlFor="chat-open-conversation" className="sr-only">
          Ouvrir une ancienne conversation
        </label>
        <select
          id="chat-open-conversation"
          aria-label="Ouvrir une ancienne conversation"
          value=""
          disabled={availableConversations.length === 0}
          onChange={(event) => {
            const id = event.target.value;
            if (id) openSavedConversation(id);
          }}
          className="ml-auto max-w-[14rem] shrink-0 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-xs text-ink transition focus:border-neon/60 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <option value="">
            {availableConversations.length === 0
              ? 'Aucune ancienne conversation'
              : 'Ouvrir une conversation…'}
          </option>
          {availableConversations.map((row) => (
            <option key={row.id} value={row.id}>
              {row.title} · {row.messageCount} message{row.messageCount > 1 ? 's' : ''}
            </option>
          ))}
        </select>
        {archivedConversations.length > 0 && (
          <>
            <label htmlFor="chat-restore-conversation" className="sr-only">
              Désarchiver une conversation
            </label>
            <select
              id="chat-restore-conversation"
              aria-label="Désarchiver une conversation"
              value=""
              onChange={(event) => {
                const id = event.target.value;
                if (id) void restoreArchivedConversation(id);
              }}
              className="max-w-[14rem] shrink-0 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-xs text-ink transition focus:border-neon/60"
            >
              <option value="">Désarchiver une conversation…</option>
              {archivedConversations.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.title} · {row.messageCount} message{row.messageCount > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </>
        )}
        <button
          type="button"
          onClick={createTab}
          disabled={tabs.length >= MAX_OPEN_TABS}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neon/40 bg-neon/[0.06] px-2.5 py-1.5 text-xs font-semibold text-neon transition hover:bg-neon/10 disabled:cursor-not-allowed disabled:opacity-40"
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
