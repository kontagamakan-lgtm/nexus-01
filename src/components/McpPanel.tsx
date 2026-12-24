import { useCallback, useEffect, useState } from 'react';
import { CircleAlert, FilePlus2, LoaderCircle, Plug, Save, ShieldCheck } from 'lucide-react';
import { useToast } from './toast-context';
import { api, errorMessage } from '../lib/ipc';
import type { HexStatus, SettingsView } from '../lib/types';

const inputClass =
  'w-full rounded-lg border border-line bg-panel-2 px-3 py-2 font-mono text-xs focus:border-neon/60 disabled:opacity-50';
const smallButton =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-40';

const MAX_MCP_SERVERS = 5;

const EXAMPLE = `[
  {
    "name": "exemple",
    "command": "node",
    "args": ["C:/outils/mon-serveur-mcp.js"],
    "enabled": true
  }
]`;

const SNOW_SHOT_EXAMPLE = `[
  {
    "name": "snow-shot",
    "command": "C:/Program Files/Snow Shot/bin/snow-shot-mcp.exe",
    "args": ["--launch-app"],
    "enabled": true
  }
]`;

const HEX_EXAMPLE = `[
  {
    "name": "hex",
    "command": "hex",
    "args": ["mcp"],
    "enabled": true
  }
]`;

const MARKITDOWN_EXAMPLE = `[
  {
    "name": "markitdown",
    "command": "markitdown-mcp",
    "args": [],
    "enabled": true,
    "allowedTools": ["convert_to_markdown"]
  }
]`;

const INFISICAL_EXAMPLE = `[
  {
    "name": "infisical",
    "command": "electron/infisical-mcp-launcher.cjs",
    "args": ["--data-dir", "<dossier-de-donnees-NEXUS>"],
    "enabled": true,
    "allowedTools": ["list-projects", "list-folders", "list-secrets"]
  }
]`;

const YTDLP_EXAMPLE = `[
  {
    "name": "yt-dlp",
    "command": "electron/ytdlp-mcp-server.cjs",
    "args": [],
    "enabled": true,
    "allowedTools": ["inspect_media", "list_playlist", "download_media"]
  }
]`;

const FREEFALL_EXAMPLE = `[
  {
    "name": "freefall",
    "command": "freefall",
    "args": ["mcp"],
    "enabled": false,
    "allowedTools": ["freefall_observe", "freefall_task_status", "freefall_tasks", "freefall_decide", "freefall_stop"]
  }
]`;

const PLAYWRIGHT_OBSERVE = [
  'browser_navigate', 'browser_navigate_back', 'browser_snapshot', 'browser_find', 'browser_wait_for',
  'browser_take_screenshot', 'browser_console_messages', 'browser_network_requests', 'browser_network_request',
  'browser_tabs', 'browser_resize', 'browser_close',
];
const PLAYWRIGHT_INTERACT = [
  'browser_click', 'browser_hover', 'browser_drag', 'browser_drop', 'browser_select_option',
  'browser_type', 'browser_press_key', 'browser_fill_form', 'browser_handle_dialog', 'browser_file_upload',
];
const PLAYWRIGHT_TESTING = [
  'browser_verify_element_visible', 'browser_verify_text_visible', 'browser_verify_list_visible',
  'browser_verify_value', 'browser_generate_locator',
];
const PLAYWRIGHT_NETWORK = ['browser_route', 'browser_route_list', 'browser_unroute', 'browser_network_state_set'];

const PLAYWRIGHT_ORIGINS = 'http://127.0.0.1:*;http://localhost:*';

type PlaywrightProfileId = 'lecture-seule' | 'test-local' | 'recette-complete';

const PLAYWRIGHT_PROFILES: {
  id: PlaywrightProfileId;
  label: string;
  description: string;
  args: string[];
  allowedTools: string[];
}[] = [
  {
    id: 'lecture-seule',
    label: 'Lecture seule',
    description: 'Observation, assertions et captures dans Captures/, sans clic ni saisie.',
    args: [
      '--isolated', '--headless', '--no-webmcp', '--caps=testing,config', '--allowed-origins', PLAYWRIGHT_ORIGINS,
    ],
    allowedTools: [...PLAYWRIGHT_OBSERVE, ...PLAYWRIGHT_TESTING, 'browser_get_config'],
  },
  {
    id: 'test-local',
    label: 'Test local',
    description: 'Observation et interaction contrôlée (clic, saisie, formulaires, envoi limité au dossier autorisé), avec confirmation à chaque appel.',
    args: [
      '--isolated', '--headless', '--no-webmcp', '--caps=testing,config', '--allowed-origins', PLAYWRIGHT_ORIGINS,
    ],
    allowedTools: [
      ...PLAYWRIGHT_OBSERVE, ...PLAYWRIGHT_INTERACT, ...PLAYWRIGHT_TESTING, 'browser_get_config',
    ],
  },
  {
    id: 'recette-complete',
    label: 'Recette complète contrôlée',
    description: 'Observation, interaction, assertions, réseau simulé et PDF ; stockage, vision et devtools exclus.',
    args: [
      '--isolated', '--headless', '--no-webmcp', '--caps=testing,network,pdf,config', '--allowed-origins', PLAYWRIGHT_ORIGINS,
    ],
    allowedTools: [
      ...PLAYWRIGHT_OBSERVE, ...PLAYWRIGHT_INTERACT, ...PLAYWRIGHT_TESTING,
      ...PLAYWRIGHT_NETWORK, 'browser_pdf_save', 'browser_get_config',
    ],
  },
];

function playwrightExample(profile: (typeof PLAYWRIGHT_PROFILES)[number]): string {
  return JSON.stringify([
    {
      name: 'playwright',
      command: 'electron/playwright-mcp-launcher.cjs',
      args: profile.args,
      enabled: true,
      allowedTools: profile.allowedTools,
    },
  ], null, 2);
}

export default function McpPanel({
  onSettingsUpdated,
}: {
  onSettingsUpdated?: (settings: SettingsView) => void;
}) {
  const { push } = useToast();
  const [raw, setRaw] = useState('[]');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hexStatus, setHexStatus] = useState<HexStatus | null>(null);
  const [playwrightProfile, setPlaywrightProfile] = useState<PlaywrightProfileId>('lecture-seule');

  const load = useCallback(async () => {
    try {
      const [config, hex] = await Promise.all([
        api.settings.get(),
        api.hex.status().catch(() => null),
      ]);
      setRaw(config.mcpServers || '[]');
      setHexStatus(hex && typeof hex.label === 'string' ? hex : null);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const insertTemplate = (example: string, serverName: string, label: string) => {
    if (busy) return;
    setError(null);
    const text = raw.trim();
    let current: unknown = [];
    if (text) {
      try {
        current = JSON.parse(text);
      } catch {
        const message = `Configuration MCP actuelle : JSON invalide. Corrigez-le avant d’insérer le modèle ${label}. Le texte n’a pas été modifié.`;
        setError(message);
        push(message, 'error');
        return;
      }
    }
    if (!Array.isArray(current)) {
      const message = 'Configuration MCP actuelle : une liste JSON de serveurs est attendue. Le texte n’a pas été modifié.';
      setError(message);
      push(message, 'error');
      return;
    }
    const already = current.some((row) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
      return String((row as { name?: unknown }).name || '').trim().toLowerCase() === serverName;
    });
    if (already) {
      push(`Le serveur MCP ${serverName} est déjà présent. Aucune entrée ajoutée.`, 'info');
      return;
    }
    if (current.length >= MAX_MCP_SERVERS) {
      const message = `Configuration MCP : ${MAX_MCP_SERVERS} serveurs maximum. Retirez un serveur avant d’insérer le modèle ${label}.`;
      setError(message);
      push(message, 'error');
      return;
    }
    const parsed: unknown = JSON.parse(example);
    const additions = Array.isArray(parsed) ? parsed : [parsed];
    setRaw(JSON.stringify([...current, ...additions], null, 2));
  };

  const insertSnowShot = () => insertTemplate(SNOW_SHOT_EXAMPLE, 'snow-shot', 'Snow Shot');
  const insertHex = () => insertTemplate(HEX_EXAMPLE, 'hex', 'Hex');
  const insertMarkItDown = () => insertTemplate(MARKITDOWN_EXAMPLE, 'markitdown', 'MarkItDown');
  const selectedPlaywrightProfile = PLAYWRIGHT_PROFILES.find((profile) => profile.id === playwrightProfile) || PLAYWRIGHT_PROFILES[0];
  const insertPlaywright = () => insertTemplate(
    playwrightExample(selectedPlaywrightProfile),
    'playwright',
    'Playwright MCP',
  );
  const insertInfisical = () => insertTemplate(INFISICAL_EXAMPLE, 'infisical', 'Infisical MCP');
  const insertYtdlp = () => insertTemplate(YTDLP_EXAMPLE, 'yt-dlp', 'yt-dlp MCP');
  const insertFreefall = () => insertTemplate(FREEFALL_EXAMPLE, 'freefall', 'Freefall MCP');

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api.settings.save({ mcpServers: raw });
      setRaw(next.mcpServers || '[]');
      onSettingsUpdated?.(next);
      window.dispatchEvent(new Event('nexus:refresh'));
      push('Serveurs MCP enregistrés.', 'success');
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      push(message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-line bg-panel p-5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Plug className="h-4 w-4 text-neon" aria-hidden="true" /> Serveurs MCP externes
        </h2>
      </div>
      <p className="mb-3 text-sm text-ink-dim">
        Configurez des serveurs MCP locaux (JSON) pour étendre l’agent avec des outils externes.
        Chaque serveur tourne dans une session persistante, sans shell, avec un délai par appel et
        un redémarrage propre s’il tombe. L’appel d’un outil MCP demande votre confirmation et figure
        dans le journal d’audit. Les fichiers .cmd et .bat sont refusés : utilisez un exécutable .exe
        ou node avec un script. L’auto-évolution peut modifier cette configuration.
      </p>
      <div className="mb-3 rounded-xl border border-line bg-panel-2/50 p-3">
        <p className="text-xs text-ink-dim">
          <strong className="font-semibold text-ink">Snow Shot (externe)</strong> : session
          persistante, liste blanche appliquée (réglages, identifiants, mises à jour, import/export,
          historique, nettoyage, traduction et IA en ligne bloqués). Les images et artefacts restent
          locaux dans <code className="font-mono">&lt;dossier autorisé&gt;/Captures</code>. L’enregistrement
          d’écran est désactivé par défaut ; un champ optionnel <code className="font-mono">allowedTools</code>{' '}
          peut restreindre ou autoriser explicitement des motifs, sans jamais débloquer les outils sensibles.
          Activez MCP dans Snow Shot (Paramètres → Réseau et connexions) et gardez l’application ouverte.
        </p>
      </div>
      <label htmlFor="mcp-servers" className="mb-1 block text-xs font-semibold text-ink-dim">
        Configuration JSON des serveurs MCP (5 maximum)
      </label>
      <textarea
        id="mcp-servers"
        rows={7}
        value={raw}
        onChange={(event) => setRaw(event.target.value)}
        disabled={busy}
        spellCheck={false}
        placeholder={EXAMPLE}
        className={inputClass}
      />
      <details className="mt-2 rounded-lg border border-line bg-panel-2/40 px-3 py-2 text-xs text-ink-dim">
        <summary className="cursor-pointer font-semibold text-ink">Voir le modèle Snow Shot prêt à adapter</summary>
        <pre className="mt-2 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{SNOW_SHOT_EXAMPLE}</pre>
      </details>
      <div className="mt-3 rounded-xl border border-line bg-panel-2/50 p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="flex items-center gap-1.5 font-semibold text-ink">
            <ShieldCheck className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Hex (externe, lecture seule)
          </strong>
          <span className={`rounded border px-2 py-0.5 ${hexStatus?.ready ? 'border-neon-lime/30 bg-neon-lime/5 text-neon-lime' : 'border-amber-400/30 bg-amber-400/10 text-amber-100'}`}>
            {hexStatus ? hexStatus.label : 'Statut Hex indisponible'}
          </span>
        </div>
        <p className="mt-1 text-ink-dim">
          {hexStatus?.message || 'Ouvrez Hex pour lire son statut. L’assistant de premier démarrage peut l’installer, mais NEXUS-01 ne le met pas à jour.'}
          {hexStatus?.version ? ` Version : ${hexStatus.version}.` : ''}
          {hexStatus?.model ? ` Modèle : ${hexStatus.model.name || hexStatus.model.id}${hexStatus.model.installed ? ' (installé)' : ' (manquant)'}.` : ''}
        </p>
        <p className="mt-1 text-ink-dim">
          Liste blanche stricte appliquée même avec <code className="font-mono">allowedTools</code> :{' '}
          <code className="font-mono">list_meetings</code>, <code className="font-mono">search_transcripts</code>,{' '}
          <code className="font-mono">get_transcript</code>, <code className="font-mono">get_meeting_notes</code> et{' '}
          <code className="font-mono">get_chapters</code> seulement. Aucun démarrage ni arrêt d’enregistrement de réunion.
          Hex absent : erreur seulement si l’utilisateur appelle Hex. Pack statique : <code className="font-mono">packs/hex/</code>.
        </p>
        <details className="mt-2 rounded-lg border border-line bg-panel-2/40 px-3 py-2 text-ink-dim">
          <summary className="cursor-pointer font-semibold text-ink">Voir le modèle Hex prêt à adapter</summary>
          <pre className="mt-2 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{HEX_EXAMPLE}</pre>
        </details>
      </div>
      <div className="mt-3 rounded-xl border border-line bg-panel-2/50 p-3 text-xs">
        <strong className="flex items-center gap-1.5 font-semibold text-ink">
          <ShieldCheck className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> MarkItDown (externe, stdio)
        </strong>
        <p className="mt-1 text-ink-dim">
          Prérequis : Python 3.10 à 3.14 et <code className="font-mono">pip install markitdown-mcp</code>.
          L’assistant de premier démarrage peut installer la CLI MarkItDown, mais pas ce serveur MCP, qui reste inactif par défaut. Utilisez la commande{' '}
          <code className="font-mono">markitdown-mcp</code> ou le chemin complet de{' '}
          <code className="font-mono">markitdown-mcp.exe</code>. Mode stdio uniquement : n’ajoutez pas{' '}
          <code className="font-mono">--http</code> ni <code className="font-mono">--sse</code>.
        </p>
        <p className="mt-1 text-ink-dim">
          Liste blanche stricte appliquée même avec <code className="font-mono">allowedTools</code> :{' '}
          <code className="font-mono">convert_to_markdown</code> seulement. L’argument{' '}
          <code className="font-mono">uri</code> accepte seulement un fichier local du{' '}
          <code className="font-mono">&lt;dossier autorisé&gt;</code> sous forme d’URI{' '}
          <code className="font-mono">file:///...</code> ou de chemin local. Les URI{' '}
          <code className="font-mono">http:</code>, <code className="font-mono">https:</code>,{' '}
          <code className="font-mono">data:</code> et les chemins hors dossier sont refusés.
        </p>
        <p className="mt-1 text-ink-dim">
          Serveur séparé, non fourni avec NEXUS-01. Licence MIT, Copyright Microsoft Corporation.
          L’auto-évolution peut modifier sa configuration dans <code className="font-mono">mcpServers</code>.
        </p>
        <details className="mt-2 rounded-lg border border-line bg-panel-2/40 px-3 py-2 text-ink-dim">
          <summary className="cursor-pointer font-semibold text-ink">Voir le modèle MarkItDown prêt à adapter</summary>
          <pre className="mt-2 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{MARKITDOWN_EXAMPLE}</pre>
        </details>
      </div>
      <div className="mt-3 rounded-xl border border-line bg-panel-2/50 p-3 text-xs">
        <strong className="flex items-center gap-1.5 font-semibold text-ink">
          <ShieldCheck className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Infisical MCP (avancé, externe, lecture seule et masqué)
        </strong>
        <p className="mt-1 text-ink-dim">
          Serveur officiel stdio <code className="font-mono">@infisical/mcp</code> version{' '}
          <code className="font-mono">0.1.0</code> (licence Apache-2.0), non embarqué : à installer séparément
          seulement si le besoin de dépannage est réel. Le lanceur local{' '}
          <code className="font-mono">electron/infisical-mcp-launcher.cjs</code> lit l’artefact scellé{' '}
          <code className="font-mono">infisical.json</code> (carte Paramètres → Infisical) et impose{' '}
          <code className="font-mono">INFISICAL_ENABLED_TOOLS=list-projects,list-folders,list-secrets</code> ainsi que{' '}
          <code className="font-mono">INFISICAL_MASK_SECRET_VALUES=true</code>.
        </p>
        <p className="mt-1 text-ink-dim">
          Liste blanche stricte prioritaire sur <code className="font-mono">allowedTools</code> :{' '}
          <code className="font-mono">list-projects</code>, <code className="font-mono">list-folders</code> et{' '}
          <code className="font-mono">list-secrets</code> seulement. Aucune valeur de secret n’est renvoyée à l’agent.
          Chaque appel passe par <code className="font-mono">mcp_list_tools</code> et{' '}
          <code className="font-mono">mcp_call_tool</code>, avec confirmation et audit ; le transport MCP central reste inchangé.
          Remplacez <code className="font-mono">&lt;dossier-de-donnees-NEXUS&gt;</code> par le dossier de données
          de NEXUS-01 (ou laissez le lanceur le détecter sans <code className="font-mono">--data-dir</code>).
        </p>
        <details className="mt-2 rounded-lg border border-line bg-panel-2/40 px-3 py-2 text-ink-dim">
          <summary className="cursor-pointer font-semibold text-ink">Voir le modèle Infisical prêt à adapter</summary>
          <pre className="mt-2 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{INFISICAL_EXAMPLE}</pre>
        </details>
      </div>
      <div className="mt-3 rounded-xl border border-line bg-panel-2/50 p-3 text-xs">
        <strong className="flex items-center gap-1.5 font-semibold text-ink">
          <ShieldCheck className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Playwright MCP (externe, stdio)
        </strong>
        <p className="mt-1 text-ink-dim">
          Serveur externe <code className="font-mono">@playwright/mcp</code> lancé par le lanceur local{' '}
          <code className="font-mono">electron/playwright-mcp-launcher.cjs</code>, exécuté par Electron comme Node
          (sans <code className="font-mono">.cmd</code>, <code className="font-mono">.bat</code> ni{' '}
          <code className="font-mono">npx</code>). Aucun nouvel outil agent, aucun onglet :{' '}
          <code className="font-mono">mcp_list_tools</code> et <code className="font-mono">mcp_call_tool</code> suffisent,
          avec confirmation et audit à chaque appel.
        </p>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="playwright-profile" className="mb-1 block font-semibold text-ink-dim">
              Profil Playwright MCP
            </label>
            <select
              id="playwright-profile"
              aria-label="Profil Playwright MCP"
              value={playwrightProfile}
              onChange={(event) => setPlaywrightProfile(event.target.value as PlaywrightProfileId)}
              disabled={busy}
              className="w-full rounded-lg border border-line bg-panel-2 px-3 py-2 text-xs focus:border-neon/60 disabled:opacity-50"
            >
              {PLAYWRIGHT_PROFILES.map((profile) => (
                <option key={profile.id} value={profile.id}>{profile.label}</option>
              ))}
            </select>
          </div>
          <button type="button" onClick={insertPlaywright} disabled={busy} className={smallButton}>
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            Insérer le modèle Playwright MCP
          </button>
        </div>
        <p className="mt-2 text-ink-dim">{selectedPlaywrightProfile.description}</p>
        <ul className="mt-2 list-disc space-y-1 pl-4 text-ink-dim">
          <li>
            Politique Playwright prioritaire sur <code className="font-mono">allowedTools</code>, même avec{' '}
            <code className="font-mono">*</code> : <code className="font-mono">browser_run_code_unsafe</code> toujours bloqué,{' '}
            <code className="font-mono">browser_evaluate</code> bloqué par défaut, vision et WebMCP filtrés
            (<code className="font-mono">--no-webmcp</code> imposé).
          </li>
          <li>
            Origines limitées par <code className="font-mono">--allowed-origins</code> (par défaut{' '}
            <code className="font-mono">127.0.0.1</code> et <code className="font-mono">localhost</code>),{' '}
            <code className="font-mono">--output-dir</code> forcé dans{' '}
            <code className="font-mono">&lt;dossier autorisé&gt;/Captures</code> ; les images sont enregistrées avec le préfixe{' '}
            <code className="font-mono">playwright</code>, bornées et hachées SHA-256, sans base64 exposé au modèle.
          </li>
          <li>
            <code className="font-mono">browser_file_upload</code> et PDF limités au dossier autorisé.
            <code className="font-mono">--caps=network</code> réservé au test de panne ou d’API simulée.{' '}
            <code className="font-mono">--caps=storage</code> désactivé par défaut et permis uniquement avec{' '}
            <code className="font-mono">--isolated</code> et un compte de test.{' '}
            <code className="font-mono">--caps=devtools</code> optionnel hors profils ; <code className="font-mono">--caps=vision</code> refusé.
          </li>
          <li>
            Délais Playwright adaptés dans <code className="font-mono">mcp.cjs</code> (navigation et captures jusqu’à 60 s).
            Pack Markdown statique <code className="font-mono">packs/playwright-mcp/</code> synchronisé automatiquement au démarrage ; import manuel disponible dans Revue.
          </li>
        </ul>
        <details className="mt-2 rounded-lg border border-line bg-panel-2/40 px-3 py-2 text-ink-dim">
          <summary className="cursor-pointer font-semibold text-ink">Voir le modèle Playwright prêt à adapter ({selectedPlaywrightProfile.label})</summary>
          <pre className="mt-2 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{playwrightExample(selectedPlaywrightProfile)}</pre>
        </details>
      </div>
      <div className="mt-3 rounded-xl border border-line bg-panel-2/50 p-3 text-xs">
        <strong className="flex items-center gap-1.5 font-semibold text-ink">
          <ShieldCheck className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> yt-dlp MCP (local, strict, avancé)
        </strong>
        <p className="mt-1 text-amber-200">
          Désactivé par défaut. À n’ajouter que si l’agent doit vraiment piloter yt-dlp ; sinon, la carte
          « Télécharger un média » de l’onglet Documents et OCR suffit. Aucune insertion automatique.
        </p>
        <p className="mt-1 text-ink-dim">
          Serveur local <code className="font-mono">electron/ytdlp-mcp-server.cjs</code> (stdio), sans binaire
          embarqué : yt-dlp reste optionnel et s’installe depuis l’assistant des outils externes. La politique{' '}
          <code className="font-mono">mcp-policy.cjs</code> impose le lanceur local et{' '}
          <code className="font-mono">--root &lt;dossier autorisé&gt;</code> ; les arguments libres sont refusés.
        </p>
        <p className="mt-1 text-ink-dim">
          Liste blanche stricte : <code className="font-mono">inspect_media</code>,{' '}
          <code className="font-mono">list_playlist</code> et <code className="font-mono">download_media</code> seulement.
          URL publique obligatoire, qualité dans 1080p/720p/480p/360p, audio m4a/mp3, playlist 5 éléments maximum,
          sortie dans <code className="font-mono">Medias</code>. <code className="font-mono">download_media</code> exige{' '}
          <code className="font-mono">confirm: true</code> et chaque appel <code className="font-mono">mcp_call_tool</code>{' '}
          demande votre confirmation humaine ; opérations tracées dans l’audit yt-dlp. Toujours 62 outils agent.
        </p>
        <p className="mt-1 text-ink-dim">
          Délai MCP plafonné à 120 s pour <code className="font-mono">download_media</code> ; pour les fichiers
          longs, préférez la carte « Télécharger un média » de l’onglet Documents et OCR.
        </p>
        <details className="mt-2 rounded-lg border border-line bg-panel-2/40 px-3 py-2 text-ink-dim">
          <summary className="cursor-pointer font-semibold text-ink">Voir le modèle yt-dlp MCP prêt à adapter</summary>
          <pre className="mt-2 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{YTDLP_EXAMPLE}</pre>
        </details>
      </div>
      <div className="mt-3 rounded-xl border border-line bg-panel-2/40 p-3 text-xs text-ink-dim">
        <p className="flex items-center gap-1.5 font-semibold text-ink"><ShieldCheck className="h-3.5 w-3.5 text-neon" aria-hidden="true" /> Freefall MCP (externe, désactivé par défaut, liste blanche)</p>
        <p className="mt-1">
          Serveur <code className="font-mono">freefall mcp</code> installé séparément (Windows preview, MSI non signé ; capture écran et micro possibles). Le préréglage est inséré avec <code className="font-mono">enabled: false</code>. Liste blanche permanente : freefall_observe, freefall_task_status, freefall_tasks, freefall_decide, freefall_stop. Les actions freefall_run_task, freefall_act, freefall_point et freefall_set_mode exigent en plus <code className="font-mono">allowActions: true</code> et restent soumises à confirmation. Chaque appel passe par <code className="font-mono">mcp_call_tool</code>, avec confirmation et audit <code className="font-mono">freefall_mcp_call</code>. Toujours 62 outils, aucun 63e outil ; auto-évolution inchangée.
        </p>
      </div>
      {error && (
        <p role="alert" className="mt-2 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={insertSnowShot} disabled={busy} className={smallButton}>
          <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
          Insérer le modèle Snow Shot
        </button>
        <button type="button" onClick={insertHex} disabled={busy} className={smallButton}>
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Insérer le modèle Hex
        </button>
        <button type="button" onClick={insertMarkItDown} disabled={busy} className={smallButton}>
          <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
          Insérer le modèle MarkItDown
        </button>
        <button type="button" onClick={insertInfisical} disabled={busy} className={smallButton}>
          <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
          Insérer le modèle Infisical MCP
        </button>
        <button type="button" onClick={insertYtdlp} disabled={busy} className={smallButton}>
          <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
          Insérer le modèle yt-dlp MCP
        </button>
        <button type="button" onClick={insertFreefall} disabled={busy} className={smallButton}>
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Insérer le modèle Freefall MCP
        </button>
        <button type="button" onClick={() => void save()} disabled={busy} className={smallButton}>
          {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
          Enregistrer les serveurs MCP
        </button>
        <span className="text-xs text-ink-dim">
          Outils agent : <code className="font-mono">mcp_list_tools</code> et{' '}
          <code className="font-mono">mcp_call_tool</code> (toujours 62 outils, aucun nouvel outil).
        </span>
      </div>
    </section>
  );
}
