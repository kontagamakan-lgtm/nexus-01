# Architecture de NEXUS-01

NEXUS-01 est une application Windows Electron. Le rendu React (dossier `src/`) ne parle jamais
directement au système : il passe par un pont IPC limité exposé par `electron/preload.cjs` et
consommé uniquement dans `src/lib/ipc.ts`.

## Vue d'ensemble

```text
src/ (React + Vite)
  └─ src/lib/ipc.ts ── window.nexus ── electron/preload.cjs
                                           │ IPC validé (ipc.cjs, ipc-guard.cjs)
                                           ▼
electron/ (noyau Node, sans dépendance externe)
  ├─ main.cjs            fenêtre, menu, sécurité, export
  ├─ core.cjs            orchestration, juge, évolution, arrêt des runs
  ├─ agent.cjs           boucle ReAct, outils, pause, reprise, annulation
  ├─ browser-tools.cjs   navigateur intégré et domaines autorisés
  ├─ store.cjs           stockage local atomique et chiffré
  └─ ...                 modules métier (Sculta, MCP, audit, coffre, etc.)
```

## Règles vérifiées automatiquement

Le script `scripts/verify-architecture.cjs` (commande `npm run verify:architecture`) échoue si :

- un fichier source `electron/**/*.cjs` ou `src/**/*.{ts,tsx}` dépasse **1 000 lignes**
  (dernier relevé : 136 fichiers, maximum 938 lignes) ;
- le rendu importe `electron`, `node:*` ou utilise `require()` ;
- `window.nexus` apparaît ailleurs que dans `src/lib/ipc.ts` ;
- `contextBridge` ou `ipcRenderer` est utilisé hors de `electron/preload.cjs` ;
- un module extrait listé ci-dessous ou `docs/ARCHITECTURE.md` manque.

## Règles d’interface pour les outils externes

- Avant une action qui dépend d’un outil externe optionnel (Hex, Sculta, Snow Shot, Magnitude,
  MarkItDown), l’interface vérifie le prérequis et grise l’action avec un message d’aide
  actionnable quand il manque. Elle ne laisse pas l’utilisateur consentir puis échouer.
- Le contrôle est centralisé dans le composant partagé par tous les points d’entrée (Chat,
  Agent, Documents et OCR) et testé pour les états absent, arrêté, modèle manquant et retour au
  focus.
- Au premier démarrage et depuis **Paramètres** (bouton « Relancer l’assistant d’installation des
  outils externes »), l’assistant guidé (`src/components/ExternalToolsSetup.tsx`) détecte les
  outils externes (Hex, Sculta, Snow Shot, Tesseract, Magnitude, MarkItDown, Infisical)
  et propose « Installer les outils manquants » en un clic, après accord explicite et UAC si nécessaire. Obsidian reste géré par son bouton séparé. Sculta Print est compilé avec `cargo` quand Rust (`rustc`) et cargo sont disponibles ; sinon la commande officielle `cargo install --git https://github.com/wrong-nebula/sculta sculta-print` est affichée. Le catalogue est fixe dans `electron/tool-install.cjs` : sources HTTPS officielles, winget, venv Python isolé ou cargo, aucun identifiant d’outil arbitraire, aucun shell, sorties et délais bornés. Les messages indiquent aussi la correction manuelle (ajout au PATH ou variable dédiée comme `NEXUS_HEX`).
- Après un changement d’état externe, le statut est actualisé au retour du focus ou par le
  bouton de rafraîchissement dédié.

## Modules extraits

Pour garder des fichiers lisibles et testables, les responsabilités suivantes sont isolées :

| Module | Rôle |
| --- | --- |
| `electron/window-security.cjs` | URL externes sûres, CSP, en-têtes, permissions, navigation et webviews |
| `electron/capture.cjs` | Capture de pages pour le navigateur intégré |
| `electron/test-provider.cjs` | Faux fournisseur local pour les tests et captures |
| `electron/agent-state.cjs` | Persistance des exécutions, runs et prompt système |
| `electron/core-helpers.cjs` | Prompts, limites, `ensureReady`, budget et hints Sculta |
| `electron/memory-utils.cjs` | Bornes, formatage, slug, horodatage et YAML du cerveau |
| `electron/store-codec.cjs` | Chiffrement, sérialisation, clés de jour et fichiers temporaires |
| `electron/free-providers.cjs` | Catalogue unique des fournisseurs gratuits, filtres `/models`, avertissements et `allowNoKey` |
| `electron/key-pool.cjs` | Pools de clés API par modèle, chiffrés, rotation sur quota ou refus |
| `electron/memory-recall.cjs` | Lecture, classement et extraits des notes Obsidian |
| `electron/memory-bank.cjs` | Mémoire apprenante locale inspirée de Hindsight : banques isolées, retain/recall/reflect, observations avec preuves, modèles mentaux, masquage des secrets |
| `electron/ipc-memory-bank.cjs` | Canaux IPC `memory-bank:*` de la mémoire apprenante, sans nouvel outil agent |
| `electron/store-settings.cjs` | Réglages masqués et bornes de taille du cerveau |
| `electron/store-export.cjs` | Export JSON chiffré et écriture atomique |
| `electron/sculta-utils.cjs` | Nettoyage des formats, profils d’impression et sortie JSON |
| `electron/core-evolution.cjs` | Sélection des modèles et cycle d’auto-évolution |
| `electron/evolution-signals.cjs` | Lecture des audits, traces, sauvegardes et signaux sûrs |
| `electron/magnitude-validate.cjs` | Validation des URL, identifiants, versions et options Magnitude |
| `electron/mcp-policy.cjs` | Détection Snow Shot, Hex et MarkItDown, listes blanches strictes, blocage des outils sensibles, chemins forcés dans le dossier autorisé |
| `electron/markitdown.cjs` | Adaptateur MarkItDown local optionnel pour `fs_convert` et l’index : CLI ou Python, sans shell, plugins désactivés, délai et sortie bornés |
| `electron/mcp-media.cjs` | Décodage base64 borné, contrôle du type réel, images et artefacts locaux sous `Captures/`, SHA-256 |
| `electron/snow-shot.cjs` | Capture directe Snow Shot, OCR Tesseract par défaut, OCR local Snow Shot en choix manuel |
| `electron/tool-install.cjs` | Catalogue fixe, détection et installation guidée des outils externes (sources officielles, winget, venv MarkItDown) |
| `electron/ipc-tools.cjs` | Canaux IPC `tools:status` et `tools:install` validés |
| `src/components/ExternalToolsSetup.tsx` | Assistant d’installation des outils externes (premier démarrage et Paramètres) : statut, installation en un clic, erreurs par outil |
| `src/components/BrainSettings.tsx` | Section Cerveau et mémoire Obsidian des Paramètres |
| `electron/telegram-brain.cjs` | Synchronisation manuelle Telegram → cerveau : config scellée `telegram-brain.json`, connexion MTProto code/2FA, lecture seule du canal, filtres et écriture atomique |
| `electron/ipc-telegram.cjs` | Canaux IPC Telegram validés, service partagé et vérification du cerveau actif avant synchronisation |
| `electron/telegram-auto.cjs` | Synchronisation automatique Telegram au démarrage de NEXUS ou à intervalle régulier, même service, mêmes filtres et limite du cerveau |
| `src/components/TelegramBrainSettings.tsx` | Carte Telegram de la section Cerveau : connexion, canal, sous-dossier, synchronisation manuelle ou automatique |
| `src/lib/ipc-telegram.ts`, `src/lib/types-telegram.ts` | Pont renderer Telegram et types associés |
| `src/components/MagnitudeFooter.tsx` | Dossiers GGUF, compte HF, mises à jour et diagnostics Magnitude |
| `src/components/MagnitudeShared.tsx` | Petits blocs et styles partagés du panneau Magnitude |
| `src/components/magnitude-utils.ts` | Helpers purs du panneau Magnitude |
| `src/lib/types-core.ts`, `types-extra.ts` | Types partagés scindés ; `types.ts` les réexporte |

## Sécurité Electron

- `app.enableSandbox()` et `sandbox: true` pour toutes les fenêtres.
- `contextIsolation: true`, `nodeIntegration: false`, `webviewTag: false`, `webSecurity: true`.
- CSP et en-têtes de sécurité injectés par `applyResponseSecurity` (`window-security.cjs`).
- Permissions, Bluetooth, etc. refusés par défaut dans `hardenSession`.
- Navigation externe : seuls `http(s)` et `mailto` sont ouverts par le système, le reste est bloqué.
- Le test `test/window-security.test.ts` couvre le module. Voir `docs/SECURITY.md`.

## Stockage et données

Les données et artefacts restent locaux (`%APPDATA%\NEXUS-01`). Le fichier principal et les
artefacts sont chiffrés (DPAPI / AES-256-GCM) ; sans chiffrement Windows disponible, aucune
écriture en clair n'a lieu. Voir `README.md` pour le détail des chemins et sauvegardes.

## Tests et contrôles

- `npm run test:unit` : tests unitaires et UI (Vitest).
- `npm run test:coverage` : couverture de `electron/` et `src/` (seuils dans `vitest.config.ts`).
- `npm run test:a11y` : audit d'accessibilité automatisé de l'interface.
- `npm run verify:architecture` : règles ci-dessus.
- `npm run check` : lint, types, architecture et tests locaux.
- La CI GitHub Actions épingle les actions par SHA, applique `permissions: contents: read`,
  un délai maximal, `npm audit --audit-level=moderate`, `verify:architecture` et `test:a11y`.

## Ajouts ECC adaptés

- Modules noyau : `instincts.cjs`, `evals.cjs`, `extension-audit.cjs`, `skill-review.cjs`,
  `checkpoints.cjs`, `autonomy-guard.cjs`, `cross-review.cjs`, `ecc-pack.cjs`, `context-tools.cjs`,
  `ipc-ecc.cjs`, `library-pack.cjs`, `model-presets.cjs`. `agent.cjs` délègue `context_manage` à `context-tools.cjs` pour rester sous
  1 000 lignes. Toujours 62 outils agent.
- Canaux IPC validés : `instincts:*`, `evals:*`, `skill-review:*`, `checkpoints:*`,
  `cross-review:run`, `ecc:list`, `ecc:import`.
- Interface Agent : 12 onglets (`InstinctsPanel`, `EvaluationsPanel`, `ReviewPanel`), revue
  croisée optionnelle dans `ProposalsPanel`, point de reprise et garde-fou dans `AgentTask`,
  réglage `instinctObserverEnabled` (défaut false) dans `AgentSettings`.
- Stockage chiffré : `instincts.json`, `evals.json`, `skill-review.json`,
  `commands-usage.json`, `context-checkpoints.jsonl` (sauvegarde, test de restauration et
  effacement inclus).
- Packs ECC Markdown dans `packs/ecc/` (LICENSE MIT, NOTICE.md, 7 compétences, 2 commandes).
- Snow Shot externe optionnel : `electron/mcp.cjs` garde des sessions persistantes par serveur et
  empreinte de configuration, sans limite de 50 outils (plafond 300) et avec arrêt propre,
  délai par appel et redémarrage après crash. `mcp-policy.cjs` applique la liste blanche Snow
  Shot et bloque toujours les outils sensibles ; `mcp-media.cjs` écrit les images et artefacts
  dans `<dossier autorisé>/Captures/` avec taille maximale et SHA-256. Aucun outil agent
  supplémentaire : toujours 62 outils. `mcpServers` est accessible à l’auto-évolution (validation de structure conservée).
  Interface : bouton « Insérer le modèle Snow Shot » dans `McpPanel`, boutons « Capturer avec
  Snow Shot » et « OCR avec Snow Shot » dans `DocsPanel` (canaux `documents:snow-shot-capture`
  et `documents:snow-shot-ocr`). Pack statique `packs/snow-shot/` (compétence `capture-ecran`
  et commande `/capture-ecran`, sans script). Scénario d’évaluation « Snow Shot et OCR local ».
- MarkItDown externe optionnel : `mcp-policy.cjs` force la liste blanche `convert_to_markdown`
  et limite l’argument `uri` à un fichier local du dossier autorisé (`file:` ou chemin local,
  sans URI réseau). Bouton « Insérer le modèle MarkItDown » dans `McpPanel`, mode stdio
  uniquement. `markitdown.cjs` appelle en option la CLI `markitdown` (PATH ou
  `NEXUS_MARKITDOWN_BIN`) ou l’adaptateur Python (`NEXUS_MARKITDOWN_ENGINE`, ou par défaut
  `tools/markitdown-engine/markitdown_engine.py` depuis le dépôt source) pour `fs_convert` et
  `doc-index.cjs` ; l’extracteur intégré reste le repli. Le dossier `tools/` n’est pas embarqué
  par `electron-builder` : dans l’application empaquetée, il faut la CLI ou une copie externe
  de l’adaptateur Python pointée par `NEXUS_MARKITDOWN_ENGINE`. Toujours 62 outils, aucun
  nouvel onglet, aucune modification des fichiers protégés de l’auto-évolution.
## Ajouts inspirés de Decepticon (sécurité, contrats, preuves)

- Modules noyau : `untrusted.cjs` (enveloppe `<UNTRUSTED_TOOL_OUTPUT>` et détecteur d’injection),
  `hitl-policy.cjs` (règles allow/deny/redirect, refus par défaut), `scope-guard.cjs` (périmètre
  unique, mode `observe` par défaut et `enforce` fail-closed), `audit.cjs` (signature HMAC locale
  facultative par époque de clé : les anciennes entrées restent valides, une entrée non signée
  après activation est refusée, et désactiver/réactiver ne casse pas l’historique ; chaîne
  SHA-256 conservée ; si la clé manque pour des entrées signées, la vérification échoue avec un
  message explicite). Une sauvegarde puis restauration conserve le journal d’audit et sa clé HMAC ;
  si le journal restauré n’a pas de clé, l’ancienne clé est retirée et la vérification signale la
  clé manquante. `vaccine.cjs` (incident → proposition d’évaluation
  manuelle), `opplan.cjs` (plan DAG par exécution), `evidence.cjs` (preuves révocables),
  `conclusion-verifier.cjs`, `model-profiles.cjs` (eco/max/test + repli), `skill-graph.cjs`,
  `knowledge-links.cjs`, `pack-manifest.cjs` et `enquete-pack.cjs`. Canaux IPC dans
  `ipc-decepticon.cjs`. Toujours 62 outils agent.
- Agent : toute sortie d’outil non sensible est enveloppée comme donnée non fiable et une injection
  est journalisée (`injection_detected`). Un plan OPPLAN est créé et avancé par exécution.
  L’onglet Revue expose les contrats de sécurité, les preuves et le vérificateur ; `AgentTask`
  affiche le plan et le résultat de vérification.
- Auto-évolution : accès complet aux réglages (`set_setting`), y compris les règles HITL (`hitlRules`/`hitlPolicy`), le contrat de périmètre (`scopePolicy`), la signature HMAC (`auditHmacEnabled`) et tous les réglages de sécurité, identifiants, fournisseurs et prix. La boucle vaccin
  crée des propositions `manualOnly` pour chaque catégorie d’incident : refus, injection
  détectée et évolution retirée → scénario d’évaluation (`propose_eval`) ; erreurs répétées
  (2 événements ou arrêt du garde-fou) → instinct (`propose_instinct`). Un scan ne les applique
  jamais ; seul un clic humain ajoute le scénario ou l’instinct, avec retrait possible.
- Pack Markdown `packs/enquete/` (LICENSE Apache-2.0, NOTICE.md, manifeste, 2 compétences et
  2 commandes) avec épingles SHA-256 dans `pack-pins.json`. Manifeste identique pour `packs/ecc/`.
  Aucun script ni hook. Le pack Enquête est listé et importable dans le même catalogue manuel que
  le pack ECC dans l’onglet Revue (sélection au cas par cas, « Tout importer », audit et épingles).
- Pack Markdown `packs/aas/` (14 compétences françaises adaptées d’Agentic Awesome Skills,
  licences mixtes détaillées dans NOTICE.md, manifeste et épingles SHA-256). Module
  `aas-pack.cjs`, canaux IPC `aas:list` et `aas:import`, section AAS dans le catalogue manuel
  de l’onglet Revue. Aucun script ni hook ; aucun nouvel outil agent (toujours 62).
- Pack Markdown `packs/design-dna/` (5 compétences françaises et commande `/design-dna`,
  adapté de Design DNA, Copyright (c) 2026 OzyAcc, licence MIT, manifeste et épingles
  SHA-256). Module `design-dna-pack.cjs`, canaux IPC `design:list` et `design:import`,
  section « Pack Design DNA » dans le catalogue manuel de l’onglet Revue. Synchronisé
  automatiquement au démarrage de NEXUS-01 avec import manuel disponible, source `design-dna`
  distincte de `evolution`, aucune entrée écrasée, limite de 20 éléments. Aucun script ni hook ; aucun nouvel outil agent (toujours 62).
- Pack Markdown `packs/ui-ux-pro-max/` (16 compétences françaises — 7 méthodes et 9 fiches de données distillées — et 2 commandes `/design-plan` et `/design-review`, adapté de UI UX Pro Max 2.15.0, Copyright (c) 2024 Next Level Builder, licence MIT, manifeste et épingles SHA-256). Module `ui-ux-pro-max-pack.cjs` (source `ui-ux-pro-max`, audit, limite de 20 éléments), canaux IPC `uiux:list` et `uiux:import`, section « Pack UI UX Pro Max » dans le catalogue manuel de l’onglet Revue. Synchronisé automatiquement au démarrage de NEXUS-01 avec import manuel disponible, aucune entrée écrasée. Aucun script, aucun asset lourd ni service externe ; `routage-design` reprend seulement le routage et les checklists du skill `design` source. Recherche BM25 en lecture seule dans `skill-search.cjs`, intégrée au paramètre optionnel `query` de l’outil existant `skill_read` (sans index persisté, 8 lignes maximum, extraits de 600 caractères). Aucun nouvel outil agent (toujours 62) et toujours 12 onglets.
- Pack Markdown `packs/public-apis/` (3 annuaires totalisant 74 API sans clé et HTTPS (87 testées, 13 retirées, 19 API auparavant bloquées par `robots.txt` remises après suppression du contrôle, en plus de Common Crawl et Calendrier Tempo déjà remises, DuckDuckGo Instant Answer exploitée après autorisation du type `application/x-javascript` pour un JSON valide), 2 méthodes et 2 commandes `/api-publique` et `/verifier-api`, adapté du catalogue public-apis, Copyright (c) 2022 public-apis, licence MIT, snapshot du 21 décembre 2026, manifeste et épingles SHA-256). Module `public-apis-pack.cjs` (source `public-apis`, audit, limite de 20 éléments), canaux IPC `public-apis:list` et `public-apis:import`, section « Pack API publiques » dans le catalogue manuel de l’onglet Revue. Synchronisé automatiquement au démarrage de NEXUS-01 avec import manuel disponible, aucune synchronisation GitHub automatique, aucune entrée écrasée. Aucun script, aucun asset et aucun nouvel outil agent (toujours 62) ; `web_fetch` limité à GET, HTTPS public, sans en-tête, sans POST et sans secret, sans contrôle `robots.txt` ; il accepte `application/x-javascript` quand le corps est un objet ou un tableau JSON valide. Les annuaires s’interrogent avec `skill_read` et son paramètre `query` (BM25 existant). Toujours 12 onglets et 21 scénarios par défaut.
- Pack Markdown `packs/infisical/` (5 compétences françaises distillées d’Infisical/ai-skills, Copyright (c) 2026 Infisical Inc., licence MIT, et 2 commandes `/infisical-plan` et `/infisical-diagnostic`, dossier `reference/` non importable, aucun script exécutable). Module `infisical-pack.cjs` (source `infisical`, audit, limite de 20 éléments, manifeste et épingles SHA-256), canaux IPC `infisical:list` et `infisical:import`, carte « Pack Infisical » dans l’onglet Revue. Masquage des jetons `st.<id>.<secret>`, en-têtes `Bearer` et variables `INFISICAL_*` dans `security.cjs` et motifs bloquants dans `extension-audit.cjs`. Synchronisation manuelle : `infisical.cjs` (artefact scellé `infisical.json`, modes CLI et API v4 Universal Auth, sélection de noms, ajout au pool de clés du modèle ciblé via `key-pool.cjs`, compteurs et indices masqués uniquement, audit sans valeur) et `ipc-infisical.cjs` enregistré dans `ipc.cjs` (`infisical:status`, `infisical:save`, `infisical:names`, `infisical:list-secrets`, `infisical:sync`), carte `InfisicalPanel` dans Paramètres et composant `InfisicalPoolSync` dans la fenêtre de pool de Modèles. MCP optionnel : `mcp-policy.cjs` (liste blanche stricte `list-projects`, `list-folders`, `list-secrets` prioritaire sur `allowedTools`) et `infisical-mcp-launcher.cjs` lisant l’artefact scellé et imposant `INFISICAL_ENABLED_TOOLS` et `INFISICAL_MASK_SECRET_VALUES=true` ; `@infisical/mcp` 0.1.0 (Apache-2.0) n’est pas embarqué et le transport MCP central reste inchangé. Toujours 0 nouvel outil agent (62), 0 onglet (12) et 0 scénario (21).
- Ajouts inspirés d’AFFiNE (`docs/AFFINE.md`) : pack Markdown `packs/affine/` (5 compétences françaises, 2 commandes `/affine-doc` et `/affine-plan`, 6 modèles de texte, licence MIT, `reference/mcp-externe.md` non importable, module `affine-pack.cjs`, canaux `affine:list`/`affine:import`, carte Revue, source `affine` distincte de `evolution`). Palette `CommandPalette.tsx` (Ctrl+K, lecture seule des commandes, compétences, documents, modèles et réglages existants, aucun nouvel IPC). Recherche documentaire enrichie dans `doc-index.cjs` (table `doc_links`, liens Markdown/wiki, rétroliens, documents proches par recouvrement de termes locaux, sans embeddings cloud) et affichage dans `DocsPanel.tsx`. POC d’éditeur de blocs local `AffineBlockEditorPoc.tsx` chargé par `lazy()` dans l’onglet Documents et OCR, adaptateurs `affine-markdown.ts` (import/export Markdown, HTML échappé, impression PDF), stockage scellé `affine-docs.json` via `affine-editor.cjs` et canaux `affine-docs:*` enregistrés dans `artifacts.cjs`, `backup.cjs` et `store-wipe.cjs`. POC séparé `BlockSuiteEditorPoc.tsx` (lazy, bouton « Ouvrir le POC BlockSuite ») chargeant le vrai `@blocksuite/affine@0.22.4` (MIT, npm 0.22.4 en retard sur AFFiNE 0.27.5) via `blocksuitePocPlugin()` dans `vite.config.ts` (résolution `dist/*.js`, abaissement esbuild des `accessor`, stubs CSS et `blocksuite-poc.css`), avec modes Page, Edgeless (canvas `affine-surface`, note déplaçable) et Data View interactive (`affine:database`, ajout de ligne) en mémoire, sans stockage ni réseau ; types locaux `src/types/blocksuite-poc.d.ts` et vérification `scripts/verify-blocksuite-poc.cjs` (mesures et verdict dans `docs/AFFINE.md` : chunk POC 1,49 Mo gzip chargé uniquement à la demande, 0 violation CSP, 0 violation axe-core sérieuse/critique sur les trois modes). MCP AFFiNE non branché. Toujours 0 nouvel outil agent (62), 0 onglet (12) et 0 scénario (21).
- Synchronisation Telegram → cerveau (`telegram-brain.cjs`, `ipc-telegram.cjs`, `TelegramBrainSettings.tsx`) : compte Telegram personnel via MTProto (`teleproto`, MIT, `telegram-brain.json` scellé), connexion par code et mot de passe 2FA, lecture seule d’un canal privé (résolu par titre, `@nom`, lien `t.me/c/...` ou identifiant via la liste des discussions ; lecture du plus ancien au plus récent par lots de 200 messages), import manuel des notes `.md`, `.markdown`, `.txt` et `.json` dans le sous-dossier choisi du vault (par défaut `03_Telegram/`, conversion TXT/JSON en Markdown avec frontmatter), filtre de taille (10 Mo par fichier), limite du cerveau respectée, incrémental par `lastMessageId`, noms de fichiers nettoyés et écriture atomique, échecs de téléchargement ou d’écriture conservés pour la prochaine synchronisation et fichiers en échec listés avec un bouton « Ignorer définitivement » (`telegram:ignore`, identifiants bornés dans `ignoredIds`). Option de synchronisation automatique (`telegram-auto.cjs`) au démarrage de NEXUS ou à intervalle régulier (5 à 1440 minutes) via `createTelegramService`, avec le même verrou, les mêmes filtres et la même limite du cerveau ; la restauration et l’effacement attendent la fin d’une synchronisation Telegram automatique ou manuelle en cours (`waitForIdle`) avant de modifier les données. `apiId`, `apiHash`, téléphone et session ne sont jamais renvoyés à l’interface ni exposés aux modèles ; l’auto-évolution ne lit ni ne modifie cet artefact. Toujours 0 nouvel outil agent (62), 0 onglet (12) et 0 scénario (21).
- Stockage des compétences et commandes : `extension-store.cjs` garde un index léger
  (`skills.json`, `commands.json`, format `layout: "split"`) sans corps ni modèles, un fichier
  chiffré par élément dans `skills/` et `commands/`, et les compteurs d’usage dans
  `skills-usage.json` et `commands-usage.json`. Une lecture, une commande ou un contexte ne
  relit plus tout le stockage et n’incrémente qu’un petit fichier d’usage ; la revue lit chaque
  élément une seule fois au lieu de relire tout le corpus par entrée. Les caches mémoire sont
  invalidés par taille et date des fichiers. L’ancien format monolithique reste lisible et
  migre à la première écriture ; les nouveaux fichiers et dossiers sont chiffrés, sauvegardés,
  migrés et effacés comme les autres artefacts. Tests : `test/extension-storage-load.test.ts`
  (charge et migration) et `test/extension-storage-lifecycle.test.ts` (sauvegarde complète,
  restauration et effacement).
- Compétences et commandes anglaises ou françaises : `skills.cjs` et `commands.cjs` lisent
  un frontmatter YAML simple (valeurs simples, guillemets, blocs repliés ou littéraux) et
  déduisent un nom manquant depuis le titre Markdown ou le nom de fichier transmis par
  `ipc.cjs` (`SKILL.md` utilise le dossier parent). Aucun plafond de nombre (`MAX_SKILLS` et
  `MAX_COMMANDS` valent `Number.MAX_SAFE_INTEGER`, aucune troncature à l’enregistrement) ;
  bornes techniques : 200 000 caractères par compétence, 100 000 par commande, 4 000 par
  description, 250 000 caractères audités. Les scripts actifs, shebangs, `allowed-tools`,
  secrets et injections restent refusés ; une balise `<script>` dans un bloc de code Markdown
  est seulement signalée en avertissement non bloquant. La revue met en cache les jetons pour
  comparer un grand corpus et le contexte des commandes ne rend que les procédures qui
  tiennent dans le budget.
- Commandes automatiques : `commands.promptContext` place les commandes actives dans le
  prompt système de l’agent (`agent-state.cjs`), classées par mots de la demande, avec
  procédure complète ou liste courte selon un budget de 5000 caractères. L’agent applique
  seul une commande pertinente sans taper `/nom`. `expandPrompt` remplace `{{prompt}}` et
  `$ARGUMENTS` pour les commandes explicites. Les archives sont exclues, les textes sont
  masqués et aucune commande ne donne de droit supplémentaire ; toujours 62 outils.
  `commands.promptContextInfo` renvoie aussi les commandes pertinentes dont la procédure
  complète entre dans le prompt (score > 0, hors commande explicite `/nom`, 8 maximum).
  `agent.cjs` les enregistre dans `autoCommands` (état, résultat, historique et événement
  `status`) ; `AgentTask.tsx` affiche leurs badges dans l’activité, le résultat et
  l’historique.
- Compétence manuelle du chat : `chat:send` transporte un `skillId` optionnel (préload et
  `src/lib/ipc.ts`). `core.runChat` lit la compétence active avec `skills.read` (masquage des
  secrets et compteur de lecture), ajoute sa procédure bornée au prompt système avec la mention
  « COMPÉTENCE CHOISIE MANUELLEMENT » et l’enregistre en `skill_name` / `skill_title` sur le
  message utilisateur. Une compétence archivée ou absente est refusée. `Chat.tsx` charge
  `skills.list`, filtre les compétences actives et propose un sélecteur au-dessus de la zone
  d’envoi. Aucun droit supplémentaire, aucun outil agent ajouté.
- Modèle manuel du chat : `chat:send` transporte aussi un `modelId` optionnel (préload et
  `src/lib/ipc.ts`). `core.runChat` accepte un modèle actif ou inactif, l’utilise seul sans juge
  ni comparaison 3D, l’enregistre en `model_id` / `model_name` sur le message utilisateur et
  ne réserve qu’un appel au budget, sans changer son statut. Un modèle inconnu ou en
  quarantaine est refusé. Sans `modelId`, la sélection automatique reste inchangée et
  n’utilise que les modèles actifs (`pickModels`, `answerPool`, `maxParallel`, juge et
  comparaison 3D). `Chat.tsx` charge les modèles actifs et inactifs depuis `stats.get` et
  affiche un sélecteur « Modèle » groupé, avec « Automatique (sélection par défaut) » ; un
  modèle inactif reste utilisable pour un message sans être activé.
- Design DNA phase 2 : module `design-dna-scenario.cjs` (scénario utilisateur
  « Design DNA - Fidélité visuelle », ajout idempotent après clic, `mustContainAll`
  vérifié par `evals.cjs`, 21 scénarios par défaut intacts) ; module `design-passports.cjs`
  (passeports dans l’artefact chiffré `design-passports.json` ou, sur demande, note
  Obsidian via `memory.rememberKnowledge`, recherche par mots, textes masqués et bornés).
  Canaux IPC `design:visual-scenario`, `design:passports-list`, `design:passports-save`.
  Interface : bouton dans `EvaluationsPanel.tsx`, panneau `DesignPassportsPanel.tsx`
  intégré à `ReviewPanel.tsx` (toujours 12 onglets). Adaptateur externe optionnel
  `tools/design-dna-engine/` (Python/Pillow/numpy/Playwright, hors Electron, non importé
  par le noyau) : mesure, comparaison de pixels, SVG, rendu PNG Chromium et bundles `.dnab`.
- Objectifs et rôles : module `goals-roles.cjs`, stockage local dans l’artefact chiffré
  existant `goals-roles.json` (ajouté aux sauvegardes et à la migration), textes masqués
  par `redactText`, bornes 100 objectifs et 100 rôles. Source `goals-roles` distincte de
  l’auto-évolution : ce module ne lit ni ne modifie `evolution.json`, les compétences ou
  les commandes. Canaux IPC `goals-roles:list`, `goals-roles:save-goal`,
  `goals-roles:delete-goal`, `goals-roles:save-role`, `goals-roles:delete-role`. Panneau
  `GoalsRolesPanel.tsx` intégré à `ReviewPanel.tsx` (toujours 12 onglets). Aucun nouvel
  outil agent, aucun scénario et aucune action automatique.
- Pack Markdown `packs/stickman-video/` (4 compétences françaises et 3 commandes
  `/video-stickman`, `/verifier-video-stickman`, `/kit-video-stickman`, adapté de
  Stickman Video Director, Copyright (c) 2026 Stickman Video Director contributors,
  licence MIT pour le code, médias sous licences séparées, manifeste et épingles
  SHA-256). Module `stickman-pack.cjs`, canaux IPC `stickman:list`, `stickman:import` et
  `stickman:eval-scenario`, section « Pack Stickman » dans le catalogue manuel de
  l’onglet Revue. Synchronisé automatiquement au démarrage de NEXUS-01 avec import manuel disponible, source `stickman-video` distincte de
  `evolution`, aucune entrée écrasée, limite de 20 éléments. Aucun script, aucun asset
  binaire et aucun nouvel outil agent (toujours 62).
- Scénario Stickman : module `stickman-scenario.cjs` (scénario utilisateur
  « Stickman - Portes d’approbation », ajout idempotent après clic dans Évaluations,
  21 scénarios par défaut intacts). Adaptateur externe optionnel
  `tools/stickman-engine/` : Python standard seulement, hors Electron et hors bundle,
  commandes `doctor`, `inventory` et `run` (relais vers une installation séparée du
  dépôt source, refus de `approve` et `deliver`), wrapper MCP local en lecture seule
  `mcp_server.py` (`stickman_doctor`, `stickman_inventory`). Sélection légère externe
  `tools/stickman-engine/selection/` : 3 polices OFL 1.1 et 5 sons CC0 1.0 avec
  preuves, hors bundle ; aucune bibliothèque audio, aucune police et aucune image ne
  sont embarquées dans l’application ; toujours 12 onglets.
- Stockage chiffré : `hitl-policy.json`, `scope-policy.json`, `pack-pins.json`, `opplan.json`,
  `evidence.json`, `design-passports.json`, `audit/audit-hmac.key` (clé locale) et journaux habituels.

- Bibliothèque libre dans `packs/bibliotheque/` (LICENSE CC BY 4.0, NOTICE.md, manifeste,
  5 fiches compactes, 7 sources anglaises, commande `/ressource` et compétence
  `bibliotheque-ressources`). Canaux IPC `library:list` et `library:install` ; import
  `models:add-trio` ; notes de bibliothèque toujours incluses dans le rappel mémoire.

- yt-dlp optionnel (aucun binaire embarqué, aucun nouvel outil agent, aucun nouvel onglet,
  aucun nouveau scénario par défaut) : `electron/ytdlp.cjs` est l’adaptateur unique (options
  fixes, sans shell, délai borné, sortie `<dossier autorisé>/Medias`, noms nettoyés, refus
  `--exec`, plugins, cookies, configurations externes et chemins libres). Installation et
  mise à jour manuelles vérifiées SHA-256 via `electron/ytdlp-install.cjs` et le catalogue
  `electron/tool-install.cjs` (`yt-dlp`, `ffmpeg + ffprobe` optionnels, variable
  `NEXUS_YTDLP_BIN`). Service IPC `electron/ipc-ytdlp.cjs` (`ytdlp:*`) : statut, inspection
  `-J --skip-download`, playlist `--flat-playlist -J` puis `--playlist-items` (5 max), vidéo
  à qualité fixe, audio m4a/mp3 avec ffmpeg puis transcription Hex locale, sous-titres
  manuels/automatiques convertis en Markdown et note source du cerveau Obsidian, miniature
  optionnelle bornée. Carte UI `MediaDownloadPanel.tsx` dans l’onglet existant Documents et
  OCR. Pack Markdown `packs/yt-dlp/` (6 éléments, manifeste SHA-256, synchronisé automatiquement
  au démarrage avec import manuel disponible, épingles, source distincte de l’auto-évolution) via
  `electron/ytdlp-pack.cjs` et les canaux
  `ytdlp-pack:*`. Serveur MCP local strict `electron/ytdlp-mcp-server.cjs` (stdio,
  `inspect_media`, `list_playlist`, `download_media` avec `confirm: true`) imposé par
  `mcp-policy.cjs` (liste blanche, lanceur local, `--root <dossier autorisé>`, arguments
  fixes). Toujours 62 outils agent, 12 onglets et 21 scénarios par défaut.

- Humanizer (pack Markdown statique, aucun outil agent, aucun onglet, aucun scénario) :
  `packs/humanizer/` adapte en français la méthode `blader/humanizer` 5.0.2
  (MIT © 2025 Siqi Chen, commit `772ddef05eaca885ea74a24eb3ff56c96a200a3b`) avec une
  compétence `humanizer` (26 motifs A–F, garde-fous citations/faits/chiffres/dates/
  conclusions, modes réécriture, revue, voix et fichier, texte reçu traité comme donnée
  non fiable) et une commande `/humanizer` propre à NEXUS-01. `electron/humanizer-pack.cjs`
  gère liste, synchronisation automatique au démarrage avec import manuel disponible,
  manifeste et épingles SHA-256, refus d’écraser une entrée
  existante, source `humanizer` distincte de l’auto-évolution et audit
  `humanizer_import` ; canaux `humanizer:list` et `humanizer:import`, pont
  `src/lib/types-humanizer.ts` + `src/lib/ipc-humanizer.ts`, prolongement de la carte
  packs de Revue. Aucune compétence anglaise séparée, aucune commande de mode séparée,
  aucun script, asset, hook ou MCP. Toujours 62 outils agent, 12 onglets et 21 scénarios
  par défaut.
- Superpowers (pack Markdown statique, aucun outil agent, aucun onglet, aucun scénario) :
  `packs/superpowers/` adapte en français la méthode `obra/superpowers` (MIT © 2025
  Jesse Vincent, commit `522986dabe61efd8bee711a6ffe30df679cf6195`) avec 15 compétences
  (méthode, brainstorming, plans, isolation de branche, tâches, TDD, revues, fin de
  branche, débogage, vérification, parallélisme, rédaction de compétences, diagnostic)
  et 6 commandes originales `/superpowers-*`. `electron/superpowers-pack.cjs` gère liste,
  synchronisation automatique au démarrage avec import manuel disponible, manifeste et
  épingles SHA-256, audit `superpowers_import` /
  `superpowers_import_blocked`, refus d’écraser une entrée existante et source
  `superpowers` distincte de l’auto-évolution ; canaux `superpowers:list` et
  `superpowers:import`, pont `src/lib/types-superpowers.ts` + `src/lib/ipc-superpowers.ts`,
  carte dans la Revue. Greffons, hooks de session, injection automatique, télémétrie,
  compagnon visuel, sous-agents externes, scripts et git automatique sont écartés.
  Toujours 62 outils agent, 12 onglets et 21 scénarios par défaut.
- Paperclip (pack Markdown statique, aucun outil agent, aucun onglet, aucun scénario) :
  `packs/paperclip/` adapte en français les concepts d’organisation d’agents de
  `paperclipai/paperclip` (MIT © 2025 Paperclip AI, commit
  `82eb03f10ebeee8586d28773d235545fff9051c8`) avec 10 compétences (méthode, objectifs,
  organigramme, tâches, routines, budget, revue, artefacts, évaluations, gouvernance)
  et 5 commandes originales `/paperclip-objectif`, `/paperclip-organigramme`,
  `/paperclip-tache`, `/paperclip-heartbeat` et `/paperclip-revue`.
  `electron/paperclip-pack.cjs` gère liste, synchronisation automatique au démarrage avec import
  manuel disponible, manifeste et épingles SHA-256,
  audit `paperclip_import` / `paperclip_import_blocked`, refus d’écraser une entrée
  existante et source `paperclip` distincte de l’auto-évolution ; canaux
  `paperclip:list` et `paperclip:import`, pont `src/lib/types-paperclip.ts` +
  `src/lib/ipc-paperclip.ts`, carte dans la Revue. Le serveur, PostgreSQL/PGlite,
  Better Auth, le SSO/RBAC, le cloud, le multi-organisation, le mobile, la facturation,
  les adaptateurs externes, les heartbeats comme démon, les plugins/hooks et les scripts
  sont écartés. Toujours 62 outils agent, 12 onglets et 21 scénarios par défaut.
- OpenSEO (pack Markdown statique, aucun outil agent, aucun onglet, aucun scénario) :
  `packs/open-seo/` adapte en français les méthodes SEO d’`every-app/open-seo` (MIT
  © 2026 Ben Senescu, commit `0c8af8d291f42416aa86535eaf107b08538eaae0`) avec 10
  compétences (méthode, projet, mots-clés, intentions et pages, audit de page, audit
  technique, contenu, visibilité IA, concurrents, liens) et 5 commandes
  `/openseo-projet`, `/openseo-mots-cles`, `/openseo-audit`, `/openseo-visibilite` et
  `/openseo-rapport`. `electron/openseo-pack.cjs` gère liste, synchronisation automatique au
  démarrage avec import manuel disponible, manifeste et épingles SHA-256, audit
  `openseo_import` / `openseo_import_blocked`, refus
  d’écraser une entrée existante et source `open-seo` distincte de l’auto-évolution ;
  canaux `openseo:list` et `openseo:import`, pont `src/lib/types-openseo.ts` +
  `src/lib/ipc-openseo.ts`, carte dans la Revue. Le serveur et l’hébergement
  Cloudflare/EveryApp, les comptes, la base de données, les paiements, le MCP OpenSEO,
  l’API DataForSEO, les données payantes, le crawler automatique, les files de travaux,
  les notifications, les exports serveur et les scripts sont écartés. Toujours 62
  outils agent, 12 onglets et 21 scénarios par défaut.
- ARTEX (pack Markdown statique, aucun outil agent, aucun onglet, aucun scénario) :
  `packs/artex/` adapte en français des concepts de sécurité de `baarai/artex`
  (AGPL-3.0, projet BaaRai, commit `b2431c18ea98e10cb47f14b6d710770a74744ec1`) avec
  10 compétences (méthode, périmètre et autorisation, carte des actifs et preuves,
  faits et preuves, vérification contradictoire, revue de code défensive, garde-fous et
  coûts, contenu non fiable, amélioration mesurée, leçons et lacunes) et 5 commandes
  `/artex-perimetre`, `/artex-preuves`, `/artex-revue`, `/artex-code` et `/artex-lecons`.
  `electron/artex-pack.cjs` gère liste, synchronisation automatique au démarrage avec import
  manuel disponible, manifeste et épingles SHA-256,
  audit `artex_import` / `artex_import_blocked`, refus d’écraser une entrée existante et
  source `artex` distincte de l’auto-évolution ; canaux `artex:list` et `artex:import`,
  pont `src/lib/types-artex.ts` + `src/lib/ipc-artex.ts`, carte dans la Revue. Toute
  l’infrastructure offensive et autonome d’ARTEX est retirée. Toujours 62 outils agent,
  12 onglets et 21 scénarios par défaut.
- Unslop Anything (pack Markdown statique, aucun outil agent, aucun onglet, aucun
  scénario) : `packs/unslop-anything/` adapte en français la méthode
  `erkamyaman/unslop-anything` 4.0.0 (MIT, © 2026 Erkam Yaman, commit `d1f2597`), avec
  13 compétences (méthode, signes, traitement, rapport, fiche de contexte, web, iOS,
  Android, piles, RTL, performance, profils, styles) et 6 commandes originales
  `/unslop-review`, `/unslop-treat`, `/unslop-style`, `/unslop-scan`, `/unslop-chart`
  et `/unslop-followup`. `electron/unslop-anything-pack.cjs` gère liste, synchronisation
  automatique au démarrage avec import manuel disponible, manifeste et épingles SHA-256,
  audit `unslop_import` / `unslop_import_blocked`,
  refus d’écraser une entrée existante et source `unslop-anything` distincte de
  l’auto-évolution ; canaux `unslop:list` et `unslop:import`, pont
  `src/lib/types-unslop.ts` + `src/lib/ipc-unslop.ts`, prolongement de la carte packs de
  Revue. Le détecteur Node, la sonde DOM, le hook, l’enregistreur, les installateurs
  CLI/plugins, les workflows, la recherche, les tests et les assets sont écartés ; les
  écritures proposées dans `.unslop-anything/` demandent l’accord de l’utilisateur.
  Toujours 62 outils agent, 12 onglets et 21 scénarios par défaut.

- Open-LLM-VTuber (pack Markdown statique, aucun outil agent, aucun onglet, aucun scénario) :
  `packs/open-llm-vtuber/` adapte en français des concepts de compagnon vocal, présence,
  perception consentie et présence proactive d’`Open-LLM-VTuber/Open-LLM-VTuber`
  (MIT, © 2025 Yi-Ting Chiu, commit `992309c0aa19845960228f880013d4685fde93b5`,
  version source `v1.2.1`) avec 5 compétences (méthode, compagnon vocal, présence sobre,
  perception consentie, présence proactive) et 4 commandes `/compagnon`, `/compagnon-voix`,
  `/compagnon-ecran` et `/compagnon-pauses`. `electron/open-llm-vtuber-pack.cjs` gère liste,
  synchronisation automatique au démarrage avec import manuel disponible, manifeste et
  épingles SHA-256, audit `open_llm_vtuber_import` / `open_llm_vtuber_import_blocked`,
  refus d’écraser une entrée existante et source `open-llm-vtuber` distincte de
  l’auto-évolution ; canaux `open-llm-vtuber:list` et `open-llm-vtuber:import`, pont
  `src/lib/types-open-llm-vtuber.ts` + `src/lib/ipc-open-llm-vtuber.ts`, carte dans la Revue.
  Live2D/Cubism, modèles et assets d’exemple sous licence séparée, fenêtre transparente
  cliquable à travers, VAD/micro permanent, streaming et interruption temps réel,
  fournisseurs cloud, serveur WebSocket/frontend web, Docker, adaptateurs HumeAI/Letta/Mem0,
  mémoire externe automatique, personnages YAML, fonds, sons, live Bilibili, caméra
  permanente, scripts et boucle autonome sont écartés. Toujours 62 outils agent, 12 onglets
  et 21 scénarios par défaut.

- RAG-Anything (pack Markdown statique, aucun outil agent, aucun onglet, aucun scénario) :
  `packs/rag-anything/` adapte en français des concepts de RAG multimodal de
  `HKUDS/RAG-Anything` (MIT, © 2025 Data Intelligence Lab@HKU, commit
  `585cc6c2fe95fc1ee234e28c656f4251c974bd98`) avec 6 compétences (méthode, contenu
  multimodal, index et graphe, requête hybride, requête avec vision, cycle de vie des
  documents) et 4 commandes `/rag-indexer`, `/rag-question`, `/rag-multimodal` et
  `/rag-audit`. `electron/rag-anything-pack.cjs` gère liste, synchronisation
  automatique au démarrage avec import manuel disponible, manifeste et épingles
  SHA-256, audit `rag_anything_import` / `rag_anything_import_blocked`, refus d’écraser
  une entrée existante et source `rag-anything` distincte de l’auto-évolution ; canaux
  `rag-anything:list` et `rag-anything:import`, pont `src/lib/types-rag-anything.ts` +
  `src/lib/ipc-rag-anything.ts`, carte dans la Revue. Le paquet Python `raganything`,
  `lightrag-hku`, MinerU, Docling, PaddleOCR, LibreOffice, les bibliothèques audio et
  vidéo, les fournisseurs de modèles, de vision et d’embeddings, les clés d’API, le
  stockage et le serveur LightRAG, l’interface web, les files de travaux, les scripts
  et les exemples sont écartés. Toujours 62 outils agent, 12 onglets et 21 scénarios
  par défaut.

- Hindsight (adaptation locale, sans service externe) : `electron/memory-bank.cjs` reprend les concepts de banques isolées, rétention de faits/expériences, rappel hybride (mots-clés, graphe de mots-clés, récence et fusion de rangs), observations consolidées avec preuves, modèles mentaux, réflexion locale et défense des secrets via `security.redactText`. Les notes actives de `project-memory.cjs` sont synchronisées comme faits monde ; les tâches, échanges, exécutions d’agent et décisions d’auto-évolution alimentent les expériences. Les opérations restent locales et chiffrées dans `memory-bank.json` (sauvegarde, restauration et effacement inclus), avec un budget de contexte borné. Le serveur Python/Docker/PostgreSQL, les embeddings cloud, les modèles de décision externes, les webhooks et le MCP Hindsight sont écartés : aucun réseau, aucun nouvel outil agent (toujours 62), aucun onglet (12) ni scénario (21) supplémentaire.
