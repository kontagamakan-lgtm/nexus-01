import { useEffect, useState } from 'react';
import { Activity, BookMarked, Bot, Box, CalendarClock, Database, Inbox, KeyRound } from 'lucide-react';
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
import { api, errorMessage } from '../lib/ipc';
import type { ModelRow, SettingsView } from '../lib/types';

type TabId = 'task' | 'schedule' | 'memory' | 'vault' | 'docs' | 'proposals' | 'capabilities' | 'traces' | 'studio';

const TABS: { id: TabId; label: string; icon: typeof Bot }[] = [
  { id: 'task', label: 'Tâche et autonomie', icon: Bot },
  { id: 'schedule', label: 'Planification', icon: CalendarClock },
  { id: 'memory', label: 'Mémoire projet', icon: BookMarked },
  { id: 'vault', label: 'Coffre', icon: KeyRound },
  { id: 'docs', label: 'Documents et OCR', icon: Database },
  { id: 'proposals', label: 'Propositions', icon: Inbox },
  { id: 'capabilities', label: 'Compétences et options', icon: BookMarked },
  { id: 'traces', label: 'Traces et audit', icon: Activity },
  { id: 'studio', label: 'Atelier 3D', icon: Box },
];

export default function Agent() {
  const { push } = useToast();
  const [tab, setTab] = useState<TabId>('task');
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [models, setModels] = useState<ModelRow[]>([]);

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sections de l’agent">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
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

      {tab === 'task' && <AgentTask models={models} settings={settings} />}
      {tab === 'schedule' && <SchedulePanel />}
      {tab === 'memory' && <MemoryPanel />}
      {tab === 'vault' && <VaultPanel />}
      {tab === 'docs' && <DocsPanel />}
      {tab === 'proposals' && <ProposalsPanel />}
      {tab === 'capabilities' && <CapabilitiesPanel />}
      {tab === 'traces' && <TracesPanel />}
      {tab === 'studio' && <StudioPanel />}
    </div>
  );
}
