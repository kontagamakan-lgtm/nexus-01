import { Copy, FolderPlus } from 'lucide-react';
import { rowId, text, type Row } from './magnitude-utils';
import { inputClass, PreBlock, smallButton } from './MagnitudeShared';
import type { MagnitudeStatus } from '../lib/types';

type Props = {
  busy: string;
  status: MagnitudeStatus | null;
  folderPath: string;
  setFolderPath: (value: string) => void;
  folders: Row[];
  loadFolders: () => void;
  addFolder: () => void;
  toggleFolder: (target: string, active: boolean) => void;
  hfInfo: unknown;
  checkHf: () => void;
  updateInfo: unknown;
  pinned: string;
  checkUpdate: () => void;
  checkUpdateStatus: () => void;
  installUpdate: () => void;
  unpinVersion: () => void;
  pinVersion: () => void;
  diagnosticText: string;
  copyDiagnostic: () => void;
  showDiagnostic: () => void;
};

export default function MagnitudeFooter({
  busy,
  status,
  folderPath,
  setFolderPath,
  folders,
  loadFolders,
  addFolder,
  toggleFolder,
  hfInfo,
  checkHf,
  updateInfo,
  pinned,
  checkUpdate,
  checkUpdateStatus,
  installUpdate,
  unpinVersion,
  pinVersion,
  diagnosticText,
  copyDiagnostic,
  showDiagnostic,
}: Props) {
  return (
    <>
      <div className="mt-4 border-t border-line pt-4">
        <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold">
          <FolderPlus className="h-4 w-4 text-neon" aria-hidden="true" /> Dossiers GGUF existants
        </h3>
        <p className="mb-2 text-xs text-ink-dim">
          Réutilisez les modèles déjà installés par Ollama, LM Studio, llama.cpp ou Hugging Face.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={folderPath}
            onChange={(event) => setFolderPath(event.target.value)}
            placeholder="C:\\Users\\vous\\.cache\\huggingface\\hub"
            aria-label="Dossier GGUF à ajouter"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <button type="button" onClick={() => void addFolder()} disabled={Boolean(busy) || !folderPath.trim()} className={smallButton}>Ajouter</button>
          <button type="button" onClick={() => void loadFolders()} disabled={Boolean(busy)} className={smallButton}>Lister</button>
        </div>
        {folders.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {folders.map((row, index) => {
              const target = rowId(row, index, ['path', 'id', 'name']);
              const active = row.enabled !== false;
              return (
                <li key={`${target}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-panel-2 px-3 py-2">
                  <span className="break-all font-mono text-[11px] text-ink">{target}{row.models !== undefined ? ` · ${Array.isArray(row.models) ? row.models.length : text(row.models)} modèle(s)` : ''}</span>
                  <button type="button" onClick={() => void toggleFolder(target, active)} disabled={Boolean(busy)} className={smallButton}>
                    {active ? 'Désactiver' : 'Activer'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="mt-4 grid gap-4 border-t border-line pt-4 lg:grid-cols-2">
        <div>
          <h3 className="mb-1 text-sm font-semibold">Compte Hugging Face</h3>
          <button type="button" onClick={() => void checkHf()} disabled={Boolean(busy)} className={smallButton}>
            Vérifier le compte HF
          </button>
          <PreBlock value={hfInfo} />
          <p className="mt-2 text-[11px] text-ink-dim">
            Pour un modèle protégé, connectez-vous dans le terminal :{' '}
            <code className="font-mono text-ink">magnitude hf login</code>. Pour vous déconnecter :{' '}
            <code className="font-mono text-ink">magnitude hf logout</code>. NEXUS-01 ne stocke jamais le jeton Hugging Face.
          </p>
        </div>

        <div>
          <h3 className="mb-1 text-sm font-semibold">Mises à jour Magnitude</h3>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => void checkUpdate()}
              disabled={Boolean(busy) || !status?.installed}
              className={smallButton}
            >
              Vérifier
            </button>
            <button
              type="button"
              onClick={() => void checkUpdateStatus()}
              disabled={Boolean(busy) || !status?.installed}
              className={smallButton}
            >
              Statut
            </button>
            <button
              type="button"
              onClick={() => void installUpdate()}
              disabled={Boolean(busy) || !status?.installed}
              className={smallButton}
            >
              Installer la mise à jour
            </button>
            {pinned ? (
              <button
                type="button"
                onClick={() => void unpinVersion()}
                disabled={Boolean(busy)}
                className={smallButton}
              >
                Désépingler {pinned}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void pinVersion()}
                disabled={Boolean(busy) || !status?.installed}
                className={smallButton}
              >
                Épingler la version
              </button>
            )}
          </div>
          <PreBlock value={updateInfo} />
        </div>
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="mb-1 text-sm font-semibold">Journal et diagnostic du moteur</h3>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void copyDiagnostic()} disabled={Boolean(busy)} className={smallButton}>
            <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copier le diagnostic
          </button>
          <button type="button" onClick={() => void showDiagnostic()} disabled={Boolean(busy)} className={smallButton}>
            Afficher le diagnostic
          </button>
        </div>
        {diagnosticText && <PreBlock value={diagnosticText} />}
        <div className="mt-2 rounded-lg border border-line bg-void/60 p-2.5">
          {status?.logs && status.logs.length > 0 ? (
            <pre className="max-h-40 overflow-auto font-mono text-[10px] leading-relaxed text-ink-dim">
              {status.logs.slice(-14).map((row) => `${row.at.slice(11, 19)} ${row.line}`).join('\n')}
            </pre>
          ) : (
            <p className="text-[11px] text-ink-dim">Aucune sortie du moteur capturée pour le moment.</p>
          )}
        </div>
      </div>
    </>
  );
}
