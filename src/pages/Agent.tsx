import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { Activity, BookMarked, BookOpenCheck, Bot, Box, Brain, CalendarClock, Database, FlaskConical, Inbox, KeyRound } from 'lucide-react';
import AgentTask from '../components/agent/AgentTask';
import DocsPanel from '../components/agent/DocsPanel';
import MemoryPanel from '../components/agent/MemoryPanel';
import ProposalsPanel from '../components/agent/ProposalsPanel';
import SchedulePanel from '../components/agent/SchedulePanel';
import TracesPanel from '../components/agent/TracesPanel';
import StudioPanel from '../components/agent/StudioPanel';
import VaultPanel from '../components/agent/VaultPanel';
import { useToast } from '../components/toast-context';
import CapabilitiesPanel from '../components/agent/CapabilitiesPanel';
import InstinctsPanel from '../components/agent/InstinctsPanel';
import EvaluationsPanel from '../components/agent/EvaluationsPanel';
import ReviewPanel from '../components/agent/ReviewPanel';
import { api, errorMessage } from '../lib/ipc';
import type { ModelRow, SettingsView } from '../lib/types';

type TabId = 'task' | 'schedule' | 'memory' | 'vault' | 'docs' | 'proposals' | 'capabilities' | 'instincts' | 'evals' | 'review' | 'traces' | 'studio';

const TABS: { id: TabId; label: string; icon: typeof Bot }[] = [
  { id: 'task', label: 'Tâche et autonomie', icon: Bot },
  { id: 'schedule', label: 'Planification', icon: CalendarClock },
  { id: 'memory', label: 'Mémoire projet', icon: BookMarked },
  { id: 'vault', label: 'Coffre', icon: KeyRound },
  { id: 'docs', label: 'Documents et OCR', icon: Database },
  { id: 'proposals', label: 'Propositions', icon: Inbox },
  { id: 'capabilities', label: 'Compétences et options', icon: BookMarked },
  { id: 'instincts', label: 'Instincts', icon: Brain },
  { id: 'evals', label: 'Évaluations', icon: FlaskConical },
  { id: 'review', label: 'Revue', icon: BookOpenCheck },
  { id: 'traces', label: 'Traces et audit', icon: Activity },
  { id: 'studio', label: 'Atelier 3D', icon: Box },
];

function tabFromSearch(search: string): TabId | null {
  const requested = new URLSearchParams(search).get('tab');
  return TABS.some((item) => item.id === requested) ? (requested as TabId) : null;
}

export default function Agent() {
  const { push } = useToast();
  const location = useLocation();
  const [tab, setTab] = useState<TabId>(() => tabFromSearch(location.search) || 'task');
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [models, setModels] = useState<ModelRow[]>([]);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    let alive = true;
    Promise.all([api.settings.get(), api.models.list()])
      .then(([config, list]) => {
        if (!alive) return;
        setSettings(config);
        setModels(list);
      })
      .catch((err: unknown) => {
        if (alive) push(errorMessage(err), 'error');
      });
    return () => {
      alive = false;
    };
  }, [push]);

  useEffect(() => {
    const requested = tabFromSearch(location.search);
    if (!requested) return;
    const timer = window.setTimeout(() => setTab(requested), 0);
    return () => window.clearTimeout(timer);
  }, [location.search]);

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    else return;
    event.preventDefault();
    setTab(TABS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sections de l’agent">
        {TABS.map(({ id, label, icon: Icon }, index) => (
          <button
            key={id}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            id={`agent-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={tab === id ? `agent-panel-${id}` : undefined}
            tabIndex={tab === id ? 0 : -1}
            onKeyDown={(event) => onTabKeyDown(event, index)}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              tab === id
                ? 'border-neon/60 bg-neon/10 text-neon'
                : 'border-line bg-panel-2 text-ink-dim hover:text-ink'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`agent-panel-${tab}`} aria-labelledby={`agent-tab-${tab}`}>
        {tab === 'task' && <AgentTask models={models} settings={settings} />}
        {tab === 'schedule' && <SchedulePanel />}
        {tab === 'memory' && <MemoryPanel />}
        {tab === 'vault' && <VaultPanel />}
        {tab === 'docs' && <DocsPanel />}
        {tab === 'proposals' && <ProposalsPanel />}
        {tab === 'capabilities' && <CapabilitiesPanel />}
        {tab === 'instincts' && <InstinctsPanel />}
        {tab === 'evals' && <EvaluationsPanel />}
        {tab === 'review' && <ReviewPanel />}
        {tab === 'traces' && <TracesPanel />}
        {tab === 'studio' && <StudioPanel />}
      </div>
    </div>
  );
}
