import { Component, type ErrorInfo, type ReactNode } from 'react';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { api } from '../lib/ipc';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erreur de rendu', error, info.componentStack);
    try {
      void api.app
        .logError(error.message, `${error.stack ?? ''}\n${info.componentStack ?? ''}`)
        .catch(() => {});
    } catch {
      /* le pont n'est pas disponible */
    }
  }

  private reload = () => {
    window.location.reload();
  };

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-2xl border border-rose-500/30 bg-panel p-6">
          <h1 className="flex items-center gap-2 text-lg font-semibold text-rose-200">
            <CircleAlert className="h-5 w-5" aria-hidden="true" /> L'interface a rencontré une erreur
          </h1>
          <p className="mt-2 text-sm text-ink-dim">
            Vos données locales sont intactes. Rechargez la fenêtre pour reprendre.
          </p>
          <pre className="mt-4 max-h-40 overflow-auto rounded-lg bg-void p-3 font-mono text-xs text-ink-dim">
            {error.message}
          </pre>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={this.reload}
              className="inline-flex items-center gap-2 rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-void"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Recharger
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(error.stack ?? error.message);
              }}
              className="rounded-lg border border-line px-4 py-2 text-sm text-ink transition hover:bg-panel-2"
            >
              Copier le détail
            </button>
          </div>
        </div>
      </div>
    );
  }
}
