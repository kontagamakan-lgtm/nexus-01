import { useEffect, useState, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LoaderCircle, MonitorX } from 'lucide-react';
import ErrorBoundary from './components/ErrorBoundary';
import StorageAlert from './components/StorageAlert';
import ApprovalHost from './components/ApprovalHost';
import ToastProvider from './components/Toast';
import Layout from './components/Layout';
import Agent from './pages/Agent';
import Chat from './pages/Chat';
import Console from './pages/Console';
import Evolution from './pages/Evolution';
import Journal from './pages/Journal';
import Health from './pages/Health';
import { Privacy, Terms } from './pages/Legal';
import Models from './pages/Models';
import Settings from './pages/Settings';
import Setup from './pages/Setup';
import { api, hasBridge } from './lib/ipc';

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="flex items-center gap-3 text-ink-dim">
        <LoaderCircle className="h-5 w-5 animate-spin text-neon" aria-hidden="true" />
        <p className="text-sm">Ouverture de NEXUS-01…</p>
      </div>
    </div>
  );
}

function Gate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'setup'>('loading');

  useEffect(() => {
    let alive = true;
    api.settings
      .get()
      .then((settings) => {
        if (alive) setStatus(settings.onboardingDone ? 'ready' : 'setup');
      })
      .catch(() => {
        if (alive) setStatus('setup');
      });
    return () => {
      alive = false;
    };
  }, []);

  if (status === 'loading') return <Splash />;
  if (status === 'setup') return <Setup onComplete={() => setStatus('ready')} />;
  return <>{children}</>;
}

function BridgeMissing() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-lg rounded-2xl border border-line bg-panel p-6">
        <div className="mb-3 flex items-center gap-2 text-neon">
          <MonitorX className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-base font-semibold">Ouvrez l'application Windows</h1>
        </div>
        <p className="text-sm leading-relaxed text-ink-dim">
          Cette page doit être lancée depuis NEXUS-01 sous Windows. En développement, utilisez
          <code className="mx-1 rounded bg-panel-2 px-1.5 py-0.5 font-mono text-xs">npm run dev:app</code>
          et non le navigateur.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  if (!hasBridge) return <BridgeMissing />;

  return (
    <ErrorBoundary>
      <ToastProvider>
        <StorageAlert />
        <ApprovalHost />
        <div id="app-content">
        <HashRouter>
          <Gate>
            <Layout>
              <Routes>
                <Route path="/" element={<Navigate to="/console" replace />} />
                <Route path="/console" element={<Console />} />
                <Route path="/agent" element={<Agent />} />
                <Route path="/chat" element={<Chat />} />
                <Route path="/modeles" element={<Models />} />
                <Route path="/evolution" element={<Evolution />} />
                <Route path="/journal" element={<Journal />} />
                <Route path="/sante" element={<Health />} />
                <Route path="/parametres" element={<Settings />} />
                <Route path="/confidentialite" element={<Privacy />} />
                <Route path="/conditions" element={<Terms />} />
                <Route path="*" element={<Navigate to="/console" replace />} />
              </Routes>
            </Layout>
          </Gate>
        </HashRouter>
        </div>
      </ToastProvider>
    </ErrorBoundary>
  );
}
