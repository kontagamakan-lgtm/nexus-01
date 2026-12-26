# Tests de NEXUS-01

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run test:unit` | Tests unitaires et UI (Vitest) |
| `npm run test:coverage` | Tests avec couverture de `electron/` et `src/` |
| `npm run test:a11y` | Audit d'accessibilité automatisé |
| `npm run verify:architecture` | Règles d'architecture (taille, frontières, docs) |
| `npm run test:integration:snow-shot` | Test d’intégration réel optionnel Snow Shot (`snow-shot-mcp.exe`) |
| `npm run test:integration:hex` | Test d’intégration réel optionnel Hex (`hex`) |
| `npm run test` | Tests unitaires puis scénario complet |
| `npm run check` | Lint, types, architecture et tests locaux |

Les tests Electron réels (`verify:chat-ui`, `verify:chat-model-ui`, `verify:agent-ui`,
`verify:pages-ui`, `verify:magnitude-ui`, `verify:sculta-ui`, `verify:viewer-webgl`,
`verify:affine-ui`, `verify:blocksuite-poc`, etc.) sont décrits dans `README.md`.

## Limite sous Windows

Sous Windows, Vitest est limité à 2 travailleurs (`maxWorkers: 2` dans `vitest.config.ts`).
Cette limite évite les échecs de démarrage des processus de travail Vitest (erreurs de création
de processus Windows) quand trop de travailleurs sont lancés en parallèle. Elle ne retire aucun
test et ne désactive pas l'isolation des fichiers. Le délai global des tests est de 60 s
(`hookTimeout: 30 s`) pour laisser une marge aux tests qui lancent Python, Electron ou une CLI
externe pendant que l'autre travailleur exécute un test lourd. Les tests Python/Chromium de
Design DNA gardent un délai de 180 s et le test Electron du navigateur autorisé un délai de
120 s (délai interne Electron : 90 s).

## Organisation

- `test/helpers/ui-bridge.ts` simule `window.nexus` pour les tests d'interface avec données par
  défaut (`sampleSettings`, `sampleStats`, `sampleScultaStatus`, etc.). Les handlers renvoient
  une enveloppe `{ ok: true, data }` ou `{ ok: false, error }`.
- `test/window-security.test.ts` couvre `electron/window-security.cjs` et vérifie l'intégration
  dans `main.cjs` et `browser-tools.cjs`.
- `test/browser-tools-extra.test.ts` utilise une fausse `BrowserWindow` et une fausse session.
- `test/accessibility.test.ts` monte les pages dans jsdom avec `MemoryRouter` et `ToastProvider`.
- `test/ui-dynamic-responsive.test.ts` (17 tests) couvre les non-régressions clavier (lien
  d'évitement, piège à focus des modales en état occupé, `ApprovalHost` avec erreur IPC et file
  d'approbation), les états dynamiques (squelettes de chargement des modèles et des réglages
  agent, NOYAU MUET, récupération par événement, alertes mémoire, boutons occupés),
  l'adaptation du Chat aux petits écrans et les classes de garde-fou (responsive, troncature,
  débordement) du Layout, des modales, pages et panneaux.
- `test/ui-pages-extra.test.ts` couvre les parcours Console, Chat, Setup, Atelier 3D, Modèles et
  Évolution (flux, arrêt, erreurs, formulaires, confirmations). Le parcours Chat vérifie aussi
  le sélecteur de compétence manuelle : seules les compétences actives sont listées, le
  `skillId` est envoyé, le badge apparaît, puis « Aucune » revient à un envoi normal.
- `test/chat-skill.test.ts` (3 tests) : la compétence active choisie est injectée dans le
  prompt système (« COMPÉTENCE CHOISIE MANUELLEMENT ») et tracée sur le message ; une
  compétence archivée, absente ou sans dossier de données est refusée avant tout appel ; sans
  compétence choisie, le chat reste inchangé.
- `test/extension-storage-load.test.ts` (2 tests) : charge avec 160 compétences et
  160 commandes (plusieurs Mo). Après chauffe, 60 lectures, 60 commandes et 60 contextes ne
  relisent ni ne réécrivent les index `skills.json` / `commands.json` ; seuls les petits
  fichiers d’usage sont mis à jour. La revue lit chaque élément une seule fois (320 lectures,
  aucun doublon) sans écriture, sous les seuils de temps fixés. Le second test vérifie la
  migration d’un ancien stockage monolithique sans perte de corps ni d’usage. Les accès disque
  sont contrôlés par espions sur `artifacts.readText` et `artifacts.writeText`.
- `test/extension-storage-lifecycle.test.ts` (1 test) : sauvegarde complète du stockage
  découpé (index, fichiers par élément, compteurs d’usage), altération des corps et des
  compteurs, restauration des corps et de l’usage d’origine, puis effacement avec suppression
  de `skills/`, `commands/`, `skills.json`, `commands.json`, `skills-usage.json` et
  `commands-usage.json`.
- `test/english-skills-commands.test.ts` (5 tests) : SKILL.md anglais long avec description
  multi-lignes et exemple `<script>` en bloc de code, nom déduit du titre ou du dossier,
  commande anglaise sans `name` avec nom de fichier et `$ARGUMENTS`, plus de 50 compétences
  et commandes sans troncature, refus des scripts actifs et d’`allowed-tools`.
- Suites d'auto-évolution (6 fichiers, 24 tests) :
  - `test/evolution-measurement.test.ts` (6 tests) : seuils exacts de baisse de réussite
    (25 points sans alerte, 26 avec alerte) et de coût, minimum de 4 exécutions, mélange
    métriques/traces, absence de base, stabilité sur un second scan sans doublon ni retrait ;
  - `test/evolution-rollback-integrity.test.ts` (2 tests) : retrait exact d'un réglage, d'une
    note, d'une compétence et d'une commande, refus d'un second retrait et échec sans état à
    moitié modifié ;
  - `test/evolution-loop-guards.test.ts` (5 tests) : horloge fictive, limite quotidienne et
    jour suivant, blocage de 7 jours au terme exact, rejet/échec/active, aucun retrait
    automatique après plusieurs scans, échec partiel journalisé puis cycle suivant réussi ;
  - `test/ui-evolution-journey.test.ts` (3 tests) : parcours jsdom avec le moteur réel
    (scan → alerte `role="alert"` → toast → « Retirer » → confirmation → état final → audit),
    cas « moins de 4 exécutions » sans alerte et évolution déjà retirée sans bouton ;
  - `test/evolution-resilience.test.ts` (5 tests) : 5 000 métriques et 5 000 traces en moins de
    8 s, trace corrompue ou binaire, magasin d'artefacts ou de réglages verrouillé puis restauré,
    aucun secret dans les alertes, raisons, erreurs ou journaux ;
  - `test/evolution-statistics.test.ts` (3 tests) : taux de fausses alertes sur des variations
    normales de trafic, comparaison par modèle et par type de tâche, historique des mesures et
    évolution des alertes.
- `test/critical-*-extra.test.ts` : cas limites ciblés de Magnitude, Sculta, artefacts chiffrés
  et autonomie (validations, rotations, migrations, reprises et erreurs).
- `test/main-electron.test.ts` charge `electron/main.cjs` avec une fausse API Electron :
  protections de fenêtre et de session, menus, export/import, verrouillage de la base, erreurs,
  diffusion aux fenêtres vivantes, services, planificateur, auto-évolution, Magnitude,
  `--capture`, et chemins simulés de `--smoke-test` et `--wipe-test` (succès, échec, expiration).
- `test/model-viewer.test.ts` (9 tests) couvre les formats, la taille maximale, l’inspection
  GLB (URI externes refusées), la conversion des textures GLB embarquées en data URL locale
  (sans `blob:`), le rejet des textures non raster, les mesures Sculta formatées, la détection
  WebGL/mouvement réduit et l’absence de couplage du visualiseur avec l’auto-évolution ou
  l’écriture de fichiers ; `test/helpers/glb.ts` construit des GLB de test valides, dont un
  GLB avec texture PNG.
- `test/model-loaders.test.ts` (6 tests) couvre `LoadingManager`/`URLModifier`, GLB avec pièces
  et matériaux, STL, OBJ, refus des URI externes et décodeurs Draco/KTX2 embarqués locaux.
  Le test vérifie aussi que le transcodeur KTX2 patché ne contient plus `newFunc(Function)`.
  `test/fixtures/draco-ktx2.glb` est une fixture réelle : cube compressé avec draco3d 1.5.9
  (`KHR_draco_mesh_compression`) et texture 8×8 ETC1S produite par Basis Universal 1.16.4
  (`KHR_texture_basisu`, image `image/ktx2`).
- `test/viewer-engines.test.ts` (8 tests, jsdom) utilise `test/helpers/three-mock.ts` pour couvrir le cycle complet du moteur WebGL 2 : PMREM et contour indisponibles, caméra, coupe, arêtes (dont budget sur géométrie dense), sélection par clic, AnimationMixer, nettoyage, et carte 3D de l’évolution (données complètes, vides ou uniques, WebGL absent).
- `test/ui-pages-extra.test.ts` vérifie le visualiseur 3D avec repli dans le Chat, le Journal
  et l’Atelier ; `test/sculta-extensions.test.ts` vérifie le GLB temporaire valide,
  `includeModel: false`, le GLB invalide et le GLB trop gros.
- `test/sculta-print-integration.test.ts` est ignoré sans binaire `sculta-print` ou
  `NEXUS_SCULTA_PRINT_BIN`.
- `test/snow-shot-integration.test.ts` est un test réel optionnel avec le vrai binaire
  `snow-shot-mcp.exe` (`NEXUS_SNOW_SHOT_BIN`, `PATH` ou dossiers d’installation courants).
  Snow Shot doit être ouvert avec MCP activé. Le test vérifie la liste réelle des outils filtrés,
  la session persistante, la capture directe dans `<dossier autorisé>/Captures` et les refus des
  outils sensibles et des chemins hors dossier. Sans binaire, il est ignoré avec un message clair,
  sans faux serveur MCP.
- `test/hex-integration.test.ts` est un test réel optionnel avec la vraie commande `hex`
  (`NEXUS_HEX` ou `PATH`). S’il la détecte, il vérifie le statut en lecture seule
  (`hex --version`, `hex status --json`), la liste réelle des réunions (`hex meetings list --json`),
  un export SRT réel vers `<dossier autorisé>/Hex/Sous-titres/` et le refus des outils MCP hors
  liste blanche, même avec `allowedTools: ["*"]`. Sans `hex`, il est ignoré avec un message clair,
  sans faux binaire et sans installer Hex. Sans réunion disponible, seul le test d’export SRT est
  ignoré avec un message clair.
- Nouveaux tests ECC (44 tests) :
  - `test/ecc-audit-integrity.test.ts` (7 tests) : audit des extensions, instantanés masqués,
    chaîne d'audit, hash des propositions, hash d'approbation de l'auto-évolution et
    application automatique encadrée (échec marqué `failed` et audité) ;
  - `test/ecc-instincts-evals.test.ts` (14 tests) : portée par dossier, signaux déterministes,
    observateur LLM optionnel, export sans traces, scénarios, contexte NEXUS, notation par règles et juge,
    pass@k / pass^k et plafond de budget ;
  - `test/ecc-guard-skill-review.test.ts` (8 tests) : garde-fou des cycles et des tours d'agent,
    similarité, références mortes, revue LLM et archivage ou fusion après clic humain ;
  - `test/ecc-pack-checkpoints-cross.test.ts` (17 tests) : points de reprise, suggestion vers
    75–80 %, revue croisée multi-modèles, import du pack ECC au cas par cas au-delà de 50
    entrées existantes, et canaux IPC, y compris les charges optionnelles absentes.
- `test/ui-ecc-panels.test.ts` (13 tests) : parcours fonctionnels des panneaux Instincts,
  Évaluations et Revue (actions, erreurs, états vides et rapports, catalogue Design DNA).
- `test/aas-pack.test.ts` (5 tests) : catalogue du pack AAS adapté (14 compétences valides,
  manifeste, licences et absence de script), import avec épingles SHA-256, préservation des
  entrées existantes, refus d’un manifeste non vérifié ou d’une épingle modifiée, canaux IPC
  `aas:list` et `aas:import`.
- `test/stickman-pack.test.ts` (6 tests) : catalogue du pack Stickman Vidéo (4 compétences,
  3 commandes, manifeste, NOTICE, limite de taille), import et épingles SHA-256, entrée
  existante conservée, épingle modifiée refusée, scénario « Stickman - Portes d’approbation »
  idempotent avec 21 scénarios par défaut intacts, canaux IPC `stickman:*`, invariants
  62 outils et 12 onglets.
- `test/stickman-ui.test.ts` (2 tests) : catalogue « Pack Stickman (2) » dans Revue avec
  import par sélection, bouton « Ajouter « Portes d’approbation » » dans Évaluations
  (ajout après clic, doublon signalé).
- `test/ui-ux-pro-max-pack.test.ts` (5 tests) : catalogue du pack UI UX Pro Max adapté
  (16 compétences, 2 commandes, manifeste, NOTICE, fiches de données, absence de script,
  d’URL ou d’asset lourd), import avec épingles SHA-256 et expansion de `/design-plan` et
  `/design-review`, entrée existante conservée, épingle modifiée refusée, manifeste non
  vérifié ou fichier illisible rejeté, canaux IPC `uiux:list` et `uiux:import`, invariants
  62 outils et 12 onglets.
- `test/ui-ux-pro-max-ui.test.ts` (1 test) : catalogue « Pack UI UX Pro Max (2) » dans
  Revue, attribution et import par sélection via `api.uiux.importItems`.
- `test/ui-ux-pro-max-search.test.ts` (2 tests) : recherche BM25 en mémoire (accents,
  classement, titres de section, limite d’extraits, aucun résultat, blocs de code ignorés)
  et intégration au paramètre optionnel `query` de `skill_read` sur la fiche
  `donnees-palettes` importée (réponse sans corps complet, plafond de lignes, compatibilité
  sans `query`, validation des arguments, 62 outils inchangés).
- `test/public-apis-pack.test.ts` (4 tests) : catalogue du pack API publiques (3 annuaires totalisant 74 API dont chaque ligne est Auth=Non et HTTPS=Oui après retrait de 13 API en échec, remise de 19 API auparavant bloquées par `robots.txt` après suppression du contrôle, en plus de Common Crawl et Calendrier Tempo déjà remises, et DuckDuckGo Instant Answer exploitée après autorisation du type `application/x-javascript` pour un JSON valide, 2 méthodes, 2 commandes, manifeste, licence MIT, provenance datée, absence de script ou d’asset), import manuel avec 7 épingles SHA-256 et audit `public_apis_import`, expansion de `/api-publique` et `/verifier-api`, source `public-apis`, entrée existante conservée, épingle modifiée refusée sans `allowRepin`, recherche BM25 réelle via `skill_read` avec `query` sur les trois annuaires, canaux IPC `public-apis:list` et `public-apis:import`, invariants 62 outils, 12 onglets et 21 scénarios.
- `test/ui-public-apis.test.ts` (1 test) : catalogue « Pack API publiques (7) » dans Revue, attribution public-apis, import par sélection via `api.publicApis.importItems`.
- `test/infisical-pack.test.ts` (5 tests) : catalogue du pack Infisical (5 compétences, 2 commandes, manifeste SHA-256, licence MIT 2026 Infisical Inc., provenance, dossier `reference/` non importable, aucun script), refus d’un manifeste altéré avec audit `infisical_import_blocked`, import manuel avec 7 épingles `pack: infisical` et audit `infisical_import`, expansion de `/infisical-plan` et `/infisical-diagnostic`, source distincte de `evolution`, entrée existante conservée, canaux `infisical:list` et `infisical:import`.
- `test/infisical-security.test.ts` (4 tests) : masquage du texte et des objets pour `st.<id>.<secret>`, `Bearer` et `INFISICAL_*`, clés sensibles, motifs bloquants `secret.infisical_token`, `secret.infisical_env` et `secret.bearer` dans l’audit d’extension, exemples sûrs non bloqués.
- `test/infisical-sync.test.ts` (9 tests) : artefact scellé `infisical.json` sans identifiant dans la vue publique, validations, parsing JSON CLI/API, mode CLI (noms seuls, sélection, ajout au pool, doublons, noms absents, masquage des erreurs, aucune écriture hors pool), mode API v4 Universal Auth (login, en-tête Bearer, erreurs 401/JSON masquées), variables MCP imposées, canaux IPC `infisical:status`, `save`, `names`, `list-secrets`, `sync`.
- `test/infisical-mcp.test.ts` (7 tests) : détection du serveur Infisical, liste blanche stricte prioritaire sur `allowedTools`, résolution du lanceur par `resolveInvocation`, variables imposées (`list-projects,list-folders,list-secrets`, `INFISICAL_MASK_SECRET_VALUES=true`), lecture d’artefact scellé, refus de paquet absent ou de mauvaise version, invariants 62 outils.
- `test/ui-infisical.test.ts` (4 tests) : pack Infisical dans Revue et import par sélection, carte Paramètres (liste des noms seuls, enregistrement), bouton « Synchroniser depuis Infisical » dans la fenêtre de pool de Modèles avec compteurs et indices masqués, modèle MCP Infisical dans McpPanel.
- `test/telegram-brain.test.ts` (15 tests) : connexion Telegram par code et 2FA avec client simulé, secrets absents du statut et du fichier scellé, masquage des secrets dans les erreurs, validation du canal et du sous-dossier (traversée et chemins absolus refusés), synchronisation incrémentale `.md`/`.markdown`/`.txt`/`.json` avec conversions Markdown, filtres d’extension et de taille, échec de téléchargement conservé pour la synchronisation suivante, limite du cerveau respectée et session expirée ; résolution d’un canal TeleDrive privé par titre, lien `t.me/c/...` ou identifiant, lecture des canaux de plus de 200 messages du plus ancien au plus récent sans perte ; fichier en échec ignoré définitivement puis messages suivants synchronisés, y compris après une synchronisation complète ; écriture dans le cerveau en échec conservée pour la prochaine synchronisation puis réessayée avec succès, ou ignorée définitivement ; attente de la fin d’une synchronisation Telegram automatique ou manuelle en cours avant de poursuivre une restauration ou un effacement ; mode automatique au démarrage ou à intervalle régulier avec les mêmes filtres, limite du cerveau, pause, cerveau désactivé, compte déconnecté et arrêt des minuteurs.
- `test/ui-telegram.test.ts` (4 tests) : carte Telegram dans BrainSettings (connexion code/2FA, enregistrement du canal et du mode automatique avec intervalle, synchronisation, avertissements, déconnexion), affichage du mode automatique enregistré, bouton « Ignorer définitivement » sur un fichier en échec qui relance la synchronisation, et désactivation de la synchronisation quand le cerveau Obsidian est désactivé.
- Vérification réelle du 21 décembre 2026 : CLI `@infisical/cli` 0.46.3 et serveur `@infisical/mcp` 0.1.0 testés hors dépôt (initialisation, trois outils lecture seule, motif `require.main === module`, artefact scellé avec Electron 45.7.0, erreur 401 réelle masquée). Aucun projet Infisical réel n’était disponible ; les limites sont documentées dans `packs/infisical/provenance.md`.
- `test/stickman-engine.test.ts` (5 tests, dont 4 ignorés si Python absent) : adaptateur
  externe `doctor` sans téléchargement ni écriture, `inventory` des styles et miniatures,
  `run` autorisé et refus de `approve`, `deliver` et commande inconnue, wrapper MCP
  lecture seule `stickman_doctor` et `stickman_inventory` ; contrôle de la sélection
  externe légère (3 polices OFL avec fichiers OFL et empreintes, 5 sons CC0 avec
  manifeste, crédits et preuves, moins de 500 000 octets, aucune extension lourde,
  `tools/` absent de `build.files`).
- `test/design-dna-pack.test.ts` (5 tests) : catalogue du pack Design DNA adapté
  (5 compétences et 1 commande valides, manifeste, licence MIT OzyAcc et absence de script),
  import avec épingles SHA-256, préservation des entrées existantes, refus d’un manifeste
  non vérifié ou d’une épingle modifiée, canaux IPC `design:list` et `design:import`.
- `test/commands-auto.test.ts` (5 tests) : contexte des commandes actives classé par mots,
  archives exclues, budget et liste courte, remplacement de `{{prompt}}` et `$ARGUMENTS`,
  prompt système de l’agent avec commande automatique sans `/nom`, commande explicite
  `/design-dna`. Vérifie aussi `promptContextInfo` (nom et description de la commande
  retenue), la trace `autoCommands` dans le résultat, l’état, l’historique et l’événement
  `status`, et l’absence d’indicateur pour une commande explicite `/nom`.
- `test/ui-agent-task.test.ts` (3 tests) : parcours de l’agent et affichage du badge
  « Commande automatique : /nom » dans l’activité, le résultat et l’historique.
- `test/design-dna-phase2.test.ts` (8 tests) : 21 scénarios par défaut intacts et ajout
  idempotent du scénario « Fidélité visuelle », règle `mustContainAll`, passeports dans
  l’artefact chiffré et dans une note Obsidian, masquage des secrets, recherche par mots,
  limites et canaux IPC ; adaptateur Python externe (SVG et refus d’assets distants ou
  hors dossier, mesure, rendu Chromium sans réseau ni JavaScript, comparaison de pixels
  identiques ou différents, bundle `.dnab` vérifié et extrait sans écrasement, refus ZIP
  invalide et zip-slip). Les tests Python sont ignorés si Python ou les dépendances
  optionnelles sont absents.
- `test/design-dna-phase2-ui.test.ts` (4 tests) : bouton « Ajouter « Fidélité visuelle » »
  dans Évaluations (scénario utilisateur, compteur, message déjà présent), formulaire,
  liste et recherche de passeports dans Revue, erreurs et intégration sans treizième onglet.
- `test/runtime-extra.test.ts` (7 tests) : confirmation d'approbation (délai, annulation,
  gestionnaire), faux fournisseur local HTTP/SSE et capture Electron simulée.

## Couverture

La couverture est mesurée par V8 sur `electron/**/*.cjs` et `src/**/*.{ts,tsx}`. Les seuils
minimaux sont fixés dans `vitest.config.ts` (lignes 83 %, instructions 81 %, fonctions 80 %,
branches 75 %).

Dernière mesure après l’ajout du visualiseur 3D local (three.js), de la carte 3D de
l’évolution, de MarkItDown optionnel et de leurs tests, avec `npm run test:coverage` :

- 75 fichiers de test passés et 4 ignorés (79 fichiers) ;
- 687 tests passés et 13 ignorés (700 tests) ;
- lignes : 88,14 % (seuil 83 %) ;
- instructions : 85,48 % (seuil 81 %) ;
- fonctions : 82,01 % (seuil 80 %) ;
- branches : 77,00 % (seuil 75 %).

Les quatre seuils sont atteints avec une marge de 5,14 points en lignes, 4,48 en
instructions, 2,01 en fonctions et 2,00 en branches. Les moteurs three.js
(`src/components/model-viewer/engine.ts` et `src/components/evolution-map/engine.ts`) sont
couverts par `test/viewer-engines.test.ts` avec un faux module three.js, et contrôlés en
WebGL réel par `verify:sculta-ui` et `verify:pages-ui` avec `NEXUS_VERIFY_WEBGL=1`.
Les nouveaux modules sont couverts : `library-pack.cjs`
92,56 % des lignes, `model-presets.cjs` 92,59 % des lignes, `evals.cjs` 98,57 % des lignes.
Couverture des modules ECC :

| Module | Lignes | Instructions | Fonctions | Branches |
| --- | ---: | ---: | ---: | ---: |
| `extension-audit.cjs` | 100 % | 99,04 % | 100 % | 95,72 % |
| `instincts.cjs` | 99,53 % | 96,87 % | 100 % | 85,93 % |
| `evals.cjs` | 98,57 % | 98,77 % | 100 % | 92,56 % |
| `checkpoints.cjs` | 98,18 % | 94,61 % | 100 % | 92,59 % |
| `autonomy-guard.cjs` | 100 % | 97,65 % | 100 % | 90,9 % |
| `skill-review.cjs` | 98,85 % | 98,59 % | 100 % | 93,61 % |
| `cross-review.cjs` | 95,65 % | 92,93 % | 100 % | 82,48 % |
| `ecc-pack.cjs` | 95,23 % | 94,38 % | 93,33 % | 82,22 % |
| `ipc-ecc.cjs` | 100 % | 100 % | 100 % | 100 % |

Les modules issus du découpage des gros fichiers gardent une bonne couverture :
`memory-recall.cjs` 98,79 % des lignes, `store-settings.cjs` 100 %, `sculta-utils.cjs`
98,59 %, `core-evolution.cjs` 94,59 %, `evolution-signals.cjs` 97,08 %,
`magnitude-validate.cjs` 99 %, `capture.cjs` 92,06 % et `test-provider.cjs` 100 %.
`approval.cjs` atteint 100 % des lignes après les tests de confirmation et de délai.

`electron/main.cjs` est exécuté avec une fausse API Electron (72,61 % des lignes, 58,57 % des
branches, 90,14 % des fonctions) ; les scénarios réels `--smoke-test` et `--wipe-test` avec une
vraie fenêtre Electron restent hors tests unitaires, mais leurs chemins de démarrage, d'échec
et d'expiration sont simulés.

## Vérification manuelle récente

Vérification du 19 décembre 2026 dans Chrome headless (1280×720) sur `dist/manual-preview.html`
avec un pont `window.nexus` simulé : lien d'évitement vers `main#contenu`, piège Tab des modales
(y compris l'état « En cours… »), `ApprovalHost` (focus sur « Refuser », Échap, file,
restauration et scroll bloqué), et petits écrans 390×780 sans débordement horizontal sur
Console, Modèles, Paramètres, Agent et Chat. La modale mesure 358 px à 390 px et 278 px à
320 px ; son fond défile. Code de sortie 0, aucune erreur CDP. Détails : `docs/ACCESSIBILITY.md`
et `docs/REVUE_VISUELLE.md`.

Limites : pont `window.nexus` simulé, pas Electron réel ni lecteur d'écran ; les tests jsdom ne
mesurent pas la mise en page ; mesures limitées aux routes et tailles citées ; conformité WCAG
complète non évaluée.

## CI/CD

`.github/workflows/ci.yml` :

- actions épinglées par SHA (`checkout`, `setup-node`, `upload-artifact`) ;
- `permissions: contents: read` et `timeout-minutes: 35` ;
- `npm audit --audit-level=moderate` ;
- `npm run verify:architecture` et `npm run test:a11y` ;
- couverture publiée en artefact, build et tests Electron, dont le sélecteur de modèle du Chat
  (`npm run verify:chat-model-ui`) : mode automatique sur les seuls modèles actifs, choix d’un
  modèle inactif pour un message, badge sur le message et statut inchangé.

`.github/workflows/rea-analysis.yml` utilise aussi des actions épinglées par SHA.

## Ajouts ECC adaptés

- `npm run verify:architecture` vérifie la présence des nouveaux modules, panneaux et packs ECC.
- `test/snow-shot-mcp.test.ts` (9 tests) couvre la politique MCP Snow Shot, la session persistante,
  la liste de plus de 50 outils filtrés, le blocage des outils sensibles, le timeout, le crash et
  le redémarrage, le contrôle des chemins, les images PNG locales, les morceaux base64 réassemblés,
  la capture et l’OCR local complémentaire, `allowedTools` et le pack statique sans script.
- `test/markitdown-mcp.test.ts` (4 tests) couvre le serveur MCP MarkItDown local en stdio :
  détection par nom, binaire ou module, liste blanche forcée à `convert_to_markdown` même avec
  `allowedTools: ["*"]`, contrôle des URI `file:` dans le dossier autorisé, refus de `http:`,
  `https:`, `data:`, des hôtes distants, des dossiers et des chemins hors dossier, validation
  du modèle et appel réel contre le faux serveur MCP stdio.
- `test/markitdown-engine.test.ts` (4 tests) couvre l’adaptateur local optionnel : résolution
  CLI ou Python, refus des `.cmd`, conversion PPTX, MSG et EPUB via une fausse CLI locale,
  plugins forcés désactivés, contrôle du dossier autorisé, timeout, sortie bornée, repli sur
  l’extracteur intégré PDF et texte, intégration dans `fs_convert` et l’index documentaire.
  `test/markitdown-real.test.ts` (3 tests optionnels) utilise de vrais fichiers binaires
  `test/fixtures/markitdown/rapport-ventes.xls` et `courriel-outlook.msg` : conversion réelle
  avec MarkItDown 0.1.10, vérification via `extractTextAsync`, puis construction et recherche
  dans l’index documentaire (`docIndex.build` avec 2 fichiers, 0 ignoré, et recherche des
  marqueurs `MarkItDownXls` et `MarkItDownMsg`). Les trois tests sont ignorés quand MarkItDown
  n’est pas installé. Pour les exécuter :
  `NEXUS_MARKITDOWN_PYTHON=<python du venv> npx vitest run test/markitdown-real.test.ts`.
  Le test d’interface `test/ui-panels.test.ts` vérifie le bouton « Insérer le modèle MarkItDown »
  et le modèle JSON avec `allowedTools: ["convert_to_markdown"]`.
- `scripts/verify-agent-ui.cjs` attend 12 onglets Agent et exerce les nouveaux panneaux :
  Instincts, Évaluations et Revue, ainsi que le parcours d'auto-évolution avec alerte de mesure
  dégradée. Il vérifie aussi le bouton « Ajouter « Fidélité visuelle » » dans Évaluations et le
  panneau des passeports dans Revue, sans ajouter de scénario ni enregistrer de passeport. Le détail des parcours est dans la section suivante.
- Les 4 fichiers `test/ecc-*.test.ts` totalisent 44 tests dédiés aux modules ECC : audit,
  intégrité des hash, instincts, évaluations, points de reprise, garde-fou, revue des
  compétences, revue croisée, import du pack et charges IPC optionnelles. `test/ui-ecc-panels.test.ts`
  ajoute 9 tests fonctionnels des panneaux Instincts, Évaluations et Revue, et
  `test/accessibility.test.ts` ajoute 3 contrôles d'accessibilité dédiés.

Trois correctifs noyau ont été apportés pendant ces tests :

- `electron/extension-audit.cjs` : l'audit MCP accepte une chaîne JSON, au lieu de la remplacer
  par un objet vide.
- `electron/instincts.cjs` : `pruneOld` ignore les entrées nulles ou non-objets.
- `electron/evolution.cjs` : les événements `evolution_applied` et `evolution_rolled_back`
  utilisent la clé `actionType` au lieu de `type`. La clé `type` écrasait le type d'événement et
  cassait `audit.verify`.

## Parcours Electron réels des ajouts ECC

Vérification du 19 décembre 2026 avec `npm run verify:agent-ui`
(`electron scripts/verify-agent-ui.cjs`) : résultat `ok: true`, code de sortie 0, chaîne d'audit
valide et 27 artefacts contrôlés scellés, aucun artefact en clair. Le script lance Electron avec
le vrai preload, le vrai noyau, un fournisseur local simulé et un dossier temporaire chiffré.
Les autres scripts Electron réels passent aussi : `verify:pages-ui`, `verify:chat-ui`,
`verify:magnitude-ui` et `verify:sculta-ui`. Le parcours `verify:pages-ui` ajoute le trio de
comparaison dans Modèles : la liste `/models` du faux fournisseur est lue, puis trois modèles
actifs (`gamma`, `delta`, `epsilon`) sont ajoutés avec le fournisseur « Fournisseur local ».
Un second clic ne crée pas de doublon et affiche « Trio Fournisseur local déjà configuré. ».
Le script vérifie aussi « Ajouter tous les modèles disponibles » : les quatre modèles restants
(`gamma`, `delta`, `epsilon`, `zeta`) sont ajoutés actifs, puis un second clic affiche qu’ils
sont déjà configurés. Le script injecte ensuite un résultat de synchronisation automatique
réussi puis une panne fournisseur et vérifie que la page Modèles affiche la date, le nombre de
modèles ajoutés et le message « Le fournisseur … n’a pas répondu ». Le nettoyage revient ensuite
aux deux modèles du test. Les tests unitaires couvrent la synchronisation de plus de 200 modèles,
l’ajout du seul nouveau modèle suivant, le plafond de sécurité de 1000 identifiants, la panne
fournisseur sans exposition de la clé et l’affichage des différents résultats.

`test/free-providers-keys.test.ts` (14 tests) couvre le lot sûr : catalogue gratuit (Groq en
premier avec 3 modèles et `maxParallel=2`, AxForge, avertissements Gemini et restriction
NVIDIA, OpenRouter `:free` et fournisseurs à quota faible inactifs), filtre `/models` par
aallowlist ou motif, `allowNoKey` explicite (validation, stockage, routes sans clé, en-tête
`Authorization` omis, 402 en `PROVIDER_BILLING`), et rotation de clés par modèle (stockage
chiffré, déduplication, 1 500 clés dans un même pool, rotation automatique sur 429, 402 et
401/403 dans `requests.chat`, plus de 8 clés essayées dans une même requête, et fichier du pool
non réécrit sur un appel réussi). `test/ipc-handlers.test.ts` couvre aussi le catalogue,
`settings:test` avec `allowNoKey`, les canaux IPC du pool sans exposition des clés et le
plafond `maxParallel=2` de Groq. `test/core-extra.test.ts` vérifie que Groq envoie deux
réponses et que le 3e modèle actif sert de juge.

### Les 12 onglets Agent

Le script ouvre `/agent`, attend les 12 rôles `tab`, clique chaque onglet, vérifie ses textes
attendus et l'absence d'erreur de rendu :

1. Tâche et autonomie ;
2. Planification ;
3. Mémoire projet ;
4. Coffre ;
5. Documents et OCR ;
6. Propositions ;
7. Compétences et options ;
8. Instincts ;
9. Évaluations ;
10. Revue ;
11. Traces et audit ;
12. Atelier 3D.

Il exerce ensuite les actions des onglets existants : tâche planifiée, note de mémoire projet,
coffre et identifiant, index documentaire et installation de la bibliothèque libre, refus d'une proposition, scan d'auto-évolution
avec application automatique d'un réglage, d'une note, d'une compétence et d'une commande,
contrôle de l'absence des boutons Appliquer/Refuser dans cette section, alerte de mesure
dégradée, puis retrait manuel de chaque évolution avec confirmation : réglage restauré, note
supprimée du cerveau et de l'index, compétence et commande archivées. Les traces de ce cas sont
ensuite supprimées pour garder le cas Instincts isolé. La création et les versions de
compétences et commandes, instructions `AGENTS.md`, snapshots, hooks, connexions nommées,
confirmation d'écriture (accord puis refus), réglages agent, parcours agent avec contexte piloté,
suggestions et nettoyage. Les 12 onglets, la confirmation et les réglages sont validés.

### Auto-évolution : alerte de mesure dégradée et retrait manuel

- Le premier scan applique automatiquement un réglage, une note, une compétence et une commande.
  Les boutons Appliquer/Refuser sont absents de cette section.
- Le script injecte 20 métriques de base, puis 4 métriques en échec après l'application, et
  relance « Analyser maintenant ». Au second scan, la mesure est calculée comme dégradée.
- L'interface affiche l'alerte de mesure dégradée avec `role="alert"` et un toast
  `4 alerte(s) de mesure dégradée`. Les évolutions mesurées restent appliquées : aucun retrait
  automatique n'est effectué (`rolledBackAt` absent, aucun événement `evolution_rolled_back`
  dans l'audit).
- Le second scan peut appliquer une nouvelle évolution. Le script retire ensuite chaque évolution
  appliquée avec le bouton « Retirer » et la confirmation : réglage restauré à sa valeur
  initiale, note supprimée du cerveau et de l'index, compétence et commande archivées, audit
  complet. Les tests unitaires `test/ui-evolution-journey.test.ts` couvrent aussi ce parcours
  dans jsdom avec le moteur réel, le cas « moins de 4 exécutions » et une évolution déjà retirée.

### Panneau Instincts

- Le script crée deux traces locales sûres avec la même tâche et la séquence `fs_list` puis
  `fs_read_text`.
- Il ouvre l'onglet Instincts et vérifie que le bouton Observateur LLM est désactivé par défaut.
- Il clique sur « Analyser les traces ». Deux instincts de projet apparaissent : la séquence
  d'outils et la tâche répétée.
- Il clique sur « Promouvoir ». Un instinct passe dans « Globaux (1) ».
- Il clique sur « Exporter ». La zone d'export contient le format `nexus-instincts-v1` et aucune
  trace brute (`run_started` absent).

### Onglet Documents et OCR : bibliothèque libre

- Le script vérifie la section « Bibliothèque libre » : 5 fiches compactes, 7 sources anglaises,
  licence CC BY 4.0 et bouton « Installer fiches et index ».
- Après activation du bouton, il contrôle les fichiers copiés dans
  `Ressources/free-programming-books/` (`LICENSE`, `NOTICE.md`, `manifest.json`, une source et
  une fiche), la commande `/ressource`, la compétence `bibliotheque-ressources` avec la source
  `bibliotheque`, et l'index documentaire (12 fichiers, recherche « Python »).
- L'interface affiche « Bibliothèque installée » et le bouton devient « Réinstaller fiches et
  index ».

### Panneau Évaluations

- Le script ouvre l'onglet Évaluations et vérifie les 21 scénarios par défaut (dont « Snow Shot
  et OCR local »).
- Il remplit le formulaire avec le scénario « Scénario UI », puis clique sur « Enregistrer le
  scénario ». Le compteur passe à 22 scénarios.
- Il configure temporairement le fournisseur local et le modèle `alpha`, puis clique sur
  « Lancer l'évaluation ».
- Cinq appels sont effectués sur les 5 premiers scénarios sélectionnés par défaut. Le rapport
  s'affiche avec `pass@k : 60 %`, le coût et le juge LLM désactivé. Les réglages initiaux sont
  restaurés ensuite.
- Un test unitaire vérifie qu'une réponse masquée (`password=[MASQUÉ:secret]`) n'est pas
  signalée comme secret par les règles d'évaluation.
- Le candidat et le juge reçoivent le contexte NEXUS : notes projet, notes Obsidian récentes,
  compétences, commandes actives (procédures) et noms des outils, sans autorité sur la sécurité. Un test unitaire
  vérifie ce contexte, les règles alternatives (`mustContainAny`) et le nouvel essai « Réponse illisible ou trop lente ». Le harnais marque aussi en échec une réponse illisible, vide ou un délai dépassé.

### Panneau Revue

- Le script ouvre l'onglet Revue et attend le catalogue ECC avec ses 9 éléments.
- Il coche « Sélectionner planificateur », puis clique sur « Importer la sélection (1) ». La
  compétence `planificateur` est importée avec la source `ecc`. L'interface affiche
  `planificateur : importé` et `1 importé(s), 0 ignoré(s), 0 erreur(s).`
- Il clique de nouveau sur « Importer » pour le même élément. Le réimport est ignoré sans
  écrasement : `planificateur : déjà importé` et `0 importé(s), 1 ignoré(s), 0 erreur(s).`
- Il clique sur « Revue LLM optionnelle ». Le fournisseur local renvoie une liste vide :
  `0 suggestion(s) LLM reçue(s)`, aucune action n'est appliquée.

Note — le parcours `verify:agent-ui` étendu vérifie le catalogue « Pack AAS (14) » dans
Revue, importe `evaluation-agent` avec la source `aas` et contrôle son épingle SHA-256.
Il importe aussi les 13 autres compétences AAS par la sélection et vérifie les 14 épingles.
Il contrôle aussi « Pack Design DNA (6) » dans Revue : import manuel d’abord de
`scan-design-preuve`, puis des 4 autres compétences et de `/design-dna` par la sélection.
Le script vérifie les 5 compétences, la commande, les 6 épingles SHA-256, le contenu des
procédures, l’expansion de `/design-dna analyse mon affiche` et l’auto-évolution intacte
(évolutions retirées, réglage restauré, 62 outils, 21 scénarios et audit valide).
Il contrôle aussi dans la fenêtre Electron réelle le bloc « Scénario Design DNA (manuel) » et le
bouton « Ajouter « Fidélité visuelle » » dans Évaluations, sans cliquer sur le bouton : aucun
scénario Design DNA n’est ajouté. Dans Revue, il vérifie le panneau « Passeports de modèles
Design DNA (0) », le champ « Rechercher un passeport », le message « Aucun passeport enregistré. »
le formulaire et le bouton d’enregistrement désactivé, sans enregistrer de passeport : le total
reste à 0 et aucun événement d’audit `design_passport_saved` n’est créé.

Depuis le 20 décembre 2026, le parcours clique aussi sur « Ajouter « Portes d’approbation » »
dans Évaluations : le scénario manuel Stickman est ajouté (22 → 23 scénarios,
`builtin: false`, `mustContainAll` = aperçu, accord, licence, budget), un second clic affiche
« déjà présent » sans doublon et les 21 scénarios par défaut restent présents. Dans Revue, il
contrôle « Pack Stickman (7) » (4 compétences, 3 commandes, attribution et licence), importe
`cadrage-video-stickman` par son bouton « Importer », puis les 6 autres éléments par
« Importer la sélection (6) » ; il vérifie les contenus, les 7 épingles SHA-256, l’audit
`stickman_import`, l’expansion de `/video-stickman` et l’auto-évolution intacte.
Le parcours contrôle aussi le catalogue « Pack UI UX Pro Max (18) » dans Revue
(attribution, 16 compétences, 2 commandes, `/design-plan` et `/design-review`). Il importe
réellement `ui-ux-pro-max` puis la commande `/design-plan` par leurs boutons « Importer », puis
quatre fiches de données (`donnees-styles`, `donnees-palettes`, `donnees-typographie`,
`donnees-ux`) par leurs cases et le bouton « Importer la sélection (4) » :
`4 importé(s), 0 ignoré(s), 0 erreur(s).`, source `ui-ux-pro-max`, contenus identiques aux
fiches, 6 épingles SHA-256 vérifiées (5 compétences et 1 commande), événements d’audit
`uiux_import` avec `skill:ui-ux-pro-max`, `command:design-plan` puis les 4 fiches et aucune
erreur, expansion de `/design-plan refonte de la page tarifs` sans modèle réel (commande
reconnue, argument et marqueur « huit points courts » présents, `{{prompt}}` remplacé, une
utilisation comptée). Il exerce ensuite l’outil réel `skill_read` avec `query` sur chaque fiche
importée (`style minimaliste pour application de productivité` → `Minimalism & Swiss Style`,
`palette pour application médicale` → `Medical Clinic`, `police élégante pour restaurant` →
`Restaurant Menu` avec `limit: 2`, `afficher ou masquer le mot de passe` → `Password
Visibility`) : réponse sans corps complet, source `ui-ux-pro-max`, lignes et extraits valides
(600 caractères maximum), nombre de lignes limité, corps et date inchangés, puis
`zzzz-introuvable` → 0 ligne et message « Aucune ligne… ». L’auto-évolution reste intacte
(évolutions retirées, réglage restauré, 62 outils, 21 scénarios et audit valide). L’import
complet des 18 éléments et leurs 18 épingles restent couverts par
`test/ui-ux-pro-max-pack.test.ts`.
Le parcours contrôle aussi le catalogue « Pack API publiques (7) » dans Revue (attribution public-apis, 3 annuaires, 2 méthodes, 2 commandes, `/api-publique` et `/verifier-api`). Il sélectionne les 7 éléments puis clique sur « Importer la sélection (7) » : source `public-apis`, 5 compétences et 2 commandes importées, contenus identiques aux fichiers, 7 épingles SHA-256 vérifiées, événement d’audit `public_apis_import` sans erreur, expansion de `/api-publique API météo sans clé pour Paris` et `/verifier-api wttr.in` sans `{{prompt}}`, recherche BM25 réelle via `skill_read` avec `query` sur l’annuaire quotidien (`wttr.in` → `wttr.in`, puis `zzzz-introuvable` → 0 ligne), 62 outils, 12 onglets, 21 scénarios par défaut et auto-évolution intacte.
Vérification du 21 décembre 2026 avec `npm run verify:agent-ui` : `ok: true`, aucun message d’erreur, import réel de `ui-ux-pro-max`, de `/design-plan`, des quatre fiches de données et du pack API publiques (5 compétences et 2 commandes, 7 épingles SHA-256) validé, recherches BM25 réelles via `skill_read` validées, 79 artefacts scellés et aucun artefact en clair.


Le test UI `test/ui-ecc-panels.test.ts` vérifie aussi le catalogue « Pack Design DNA (2) »
dans Revue, l’attribution OzyAcc et l’appel `api.design.importItems` pour `skill:scan-design-preuve`.
Le test `test/design-dna-phase2-ui.test.ts` couvre en plus le bouton « Ajouter « Fidélité
visuelle » » (scénario utilisateur) et le panneau des passeports Design DNA.

Ces parcours couvrent les nouveaux panneaux sans appel externe. Les traces, instincts,
évaluations, revue et imports restent dans le dossier temporaire supprimé à la fin.

## Visualiseur 3D local et carte 3D de l’évolution

Vérification du 20 décembre 2026 dans Electron réel :

- `npm run verify:viewer-webgl` (24 décembre 2026) : `ok: true`. Le script démarre Electron avec
  le vrai preload et le vrai backend dans un dossier temporaire, sans appel externe ni fichier
  utilisateur. Il crée une entrée locale « Petit triangle GLB », ouvre le Journal, clique sur
  « Ouvrir le visualiseur 3D » et charge un petit GLB triangulaire local via le champ de fichier.
  Il attend `data-viewer-status="ready"`, `data-viewer-engine="webgl"`, un canevas non vide,
  `Moteur actif : WebGLRenderer WebGL 2`, le nom du fichier, l’absence de repli
  (`data-viewer-fallback="webgl2"` ou `"error"`) et de `role="alert"`, puis vérifie un contexte
  `WebGL2RenderingContext` réel non perdu. Après deux images dessinées, la capture réelle du
  canevas doit contenir plus de 0,2 % de pixels clairs et plus de 0,1 % de pixels colorés. Enfin,
  le script vérifie l’absence d’erreur console et d’erreur de page (`render-process-gone` ou
  `did-fail-load`). Les résultats sont imprimés dans la ligne `VIEWER_WEBGL {...}` avec les
  compteurs de pixels clairs, colorés et totaux. Dernier passage : capture 917 × 478,
  4 956 pixels clairs sur 438 326 (1,131 %) et 4 413 pixels colorés (1,007 %), au-dessus des
  seuils de 0,2 % et 0,1 %.
- `npm run verify:sculta-ui` (sans WebGL) : `ok: true`. Le visualiseur de l’Atelier affiche le
  repli PNG/SVG avec `WebGL 2 indisponible`, le GLB temporaire est valide (`glTF` version 2,
  SHA-256, fichier supprimé), `includeModel: false` le désactive, un GLB invalide ou de 9 Mo est
  ignoré sans casser l’aperçu. Les visualiseurs du Chat et du Journal s’ouvrent et affichent le
  repli PNG. Aucune erreur console.
- `NEXUS_VERIFY_WEBGL=1 npm run verify:sculta-ui` : `ok: true`. Le moteur WebGL 2 réel charge le
  GLB, affiche un canevas, les arêtes, la coupe visuelle, les vues orthographiques, la rotation,
  le zoom et la sélection d’une pièce. Le faux GLB contient une texture PNG embarquée : elle est
  convertie en data URL locale (`Textures GLB converties en data URL locale (1).`) et chargée
  sous `img-src 'self' data:`, sans erreur console. Un clic souris réel dans le canevas (`webContents.sendInputEvent`)
  sélectionne la pièce `atelier` par Raycaster (`aria-pressed="true"`). Un glissement souris
  réel fait tourner la caméra via OrbitControls : deux captures avant/après diffèrent et la
  sélection reste sur `atelier`.
- Le même parcours WebGL lit ensuite `test/fixtures/draco-ktx2.glb` avec les décodeurs WASM
  locaux : le visualiseur est prêt et affiche `Décodeur Draco local utilisé.` et
  `Décodeur KTX2 Basis local utilisé.`, sans erreur console. Le parcours charge aussi un GLB
  animé généré par le faux CLI : `1 animation(s) disponible(s).`, bouton `Lire l’animation`
  actif, puis `Mettre en pause`. Deux captures pendant la lecture diffèrent ; deux captures
  pendant la pause sont identiques, ce qui vérifie l’AnimationMixer réel.
- `npm run verify:pages-ui` (sans WebGL) : `ok: true`, la carte 3D de l’évolution affiche son
  repli WebGL tout en gardant le graphique SVG et le JSON du génome.
- `NEXUS_VERIFY_WEBGL=1 npm run verify:pages-ui` : `ok: true`, la carte 3D affiche un canevas
  WebGL réel avec le résumé des générations et des modèles.
- `npx vitest run test/model-viewer.test.ts test/model-loaders.test.ts test/sculta-extensions.test.ts test/style.test.ts` :
  formats, chargeurs locaux, décodeurs embarqués, GLB temporaire borné, couleurs de l’interface
  et absence de violet.

Les autres scripts de vérification coupent WebGL par défaut (`disable-gpu`, `disable-webgl`,
`disable-3d-apis`, `disable-software-rasterizer`) pour forcer le repli. Le mode
`NEXUS_VERIFY_WEBGL=1` retire ces interrupteurs et contrôle le rendu réel.
`verify:viewer-webgl` active toujours WebGL 2 et autorise le repli logiciel SwiftShader.

## yt-dlp optionnel

- `npx vitest run test/ytdlp.test.ts test/ytdlp-mcp.test.ts test/ui-ytdlp.test.ts test/tool-install.test.ts` :
  adaptateur à exécuteur simulé (aucun réseau, aucun binaire réel), URL publiques, options
  fixes sans `--exec`, inspection sans écriture, playlist limitée, téléchargement vidéo et
  audio dans `Medias`, sous-titres manuels/automatiques et note Markdown, service IPC et audit
  `tool: 'ytdlp'`, pack `packs/yt-dlp/` (manifeste, import, épingles, aucune entrée écrasée),
  politique MCP stricte, serveur MCP local à trois outils, carte UI et assistant des outils
  externes (`yt-dlp`, `ffmpeg + ffprobe` optionnels, mise à jour manuelle confirmée).
- `npx vitest run test/ui-pages-extra.test.ts test/ui-settings-extra.test.ts` : assistant des
  outils externes avec 10 entrées (8 outils requis + 2 optionnels) et compteurs `x/10 prêts`.
- Aucun test réel yt-dlp/ffmpeg/Hex n’est nécessaire : les exécuteurs et réponses sont simulés.

## Unslop Anything

- `npx vitest run test/unslop-anything-pack.test.ts` : catalogue de 19 éléments
  (13 compétences et 6 commandes), manifeste SHA-256, licence MIT 2026 Erkam Yaman,
  provenance datée et crédits amont, absence de script, d’URL ou d’asset dans les
  fichiers importables, refus d’un manifeste altéré avec audit `unslop_import_blocked`,
  import manuel avec 19 épingles `pack: unslop-anything` et audit `unslop_import`,
  source distincte de `evolution`, non-écrasement d’une entrée existante, refus d’une
  épingle modifiée sans `allowRepin`, expansion des commandes `/unslop-*`, commandes
  étroites qui ne se déclenchent pas sur des demandes sans rapport, canaux IPC
  `unslop:list` et `unslop:import`, carte Revue avec import par sélection, invariants
  62 outils, 12 onglets et 21 scénarios.
- Aucun script, aucun appel réseau et aucun modèle réel ne sont nécessaires.

## Superpowers

- `npx vitest run test/superpowers-pack.test.ts` : catalogue de 21 éléments (15 compétences
  et 6 commandes), manifeste SHA-256, licence MIT 2025 Jesse Vincent, provenance et crédits
  amont, absence de script, d’URL ou d’asset dans les fichiers importables, refus d’un
  manifeste altéré avec audit `superpowers_import_blocked`, import manuel avec 21 épingles
  `pack: superpowers` et audit `superpowers_import`, source distincte de `evolution`,
  non-écrasement d’une entrée existante, refus d’une épingle modifiée sans `allowRepin`,
  expansion des commandes `/superpowers-*`, commandes explicites sans déclenchement sur un
  sujet sans rapport, canaux IPC `superpowers:list` et `superpowers:import`, carte Revue
  avec import par sélection, invariants 62 outils, 12 onglets et 21 scénarios.
- Aucun script, aucun appel réseau et aucun modèle réel ne sont nécessaires.

## Paperclip

- `npx vitest run test/paperclip-pack.test.ts` : catalogue de 15 éléments (10 compétences
  et 5 commandes), manifeste SHA-256, licence MIT 2025 Paperclip AI, provenance et
  crédits amont, absence de script, d’URL ou d’asset dans les fichiers importables,
  refus d’un manifeste altéré avec audit `paperclip_import_blocked`, import manuel avec
  15 épingles `pack: paperclip` et audit `paperclip_import`, source distincte de
  `evolution`, non-écrasement d’une entrée existante, refus d’une épingle modifiée sans
  `allowRepin`, expansion des commandes `/paperclip-*`, commandes explicites sans
  déclenchement sur un sujet sans rapport, canaux IPC `paperclip:list` et
  `paperclip:import`, carte Revue avec import par sélection, invariants 62 outils,
  12 onglets et 21 scénarios.
- Aucun script, aucun appel réseau et aucun modèle réel ne sont nécessaires.

## OpenSEO

- `npx vitest run test/open-seo-pack.test.ts` : catalogue de 15 éléments (10 compétences
  et 5 commandes), manifeste SHA-256, licence MIT 2026 Ben Senescu, provenance, absence
  de script, d’URL ou d’asset, refus d’un manifeste altéré avec audit
  `openseo_import_blocked`, import avec audit `openseo_import`, épingles `pack: open-seo`,
  source distincte de `evolution`, non-écrasement, refus d’une épingle modifiée sans
  `allowRepin`, expansion des commandes `/openseo-*`, canaux IPC, carte Revue et
  invariants 62 outils, 12 onglets et 21 scénarios.
- Aucun script, aucun appel réseau et aucun modèle réel ne sont nécessaires.

## ARTEX

- `npx vitest run test/artex-pack.test.ts` : catalogue de 15 éléments (10 compétences
  et 5 commandes), manifeste SHA-256, licence AGPL-3.0, provenance et limite défensive,
  absence de script, d’URL ou d’asset offensif, refus d’un manifeste altéré avec audit
  `artex_import_blocked`, import avec audit `artex_import`, épingles `pack: artex`,
  source distincte de `evolution`, non-écrasement, refus d’une épingle modifiée sans
  `allowRepin`, expansion des commandes `/artex-*`, canaux IPC, carte Revue avec
  attribution unique, invariants 62 outils, 12 onglets et 21 scénarios.
- Aucun script, aucun appel réseau et aucun modèle réel ne sont nécessaires.

## Objectifs et rôles

- `npx vitest run test/goals-roles.test.ts` : stockage chiffré `goals-roles.json`, masquage
  des secrets, création et mise à jour des objectifs et rôles, source `goals-roles`,
  refus d’un rôle lié, validation des dates et statuts, canaux IPC, panneau dans Revue,
  invariants 62 outils, 12 onglets et 21 scénarios, séparation de l’auto-évolution.
- Aucun script, aucun appel réseau et aucun modèle réel ne sont nécessaires.

## Humanizer

- `npx vitest run test/humanizer-pack.test.ts` : catalogue de 2 éléments (compétence
  `humanizer`, commande `/humanizer`), fiche française de 20–30 Ko, 26 motifs A–F,
  garde-fous (citations, faits, chiffres, dates, conclusions, données non fiables),
  modes réécriture, revue, voix et fichier, commande étroite avec `{{prompt}}`, manifeste
  SHA-256, audit, source `humanizer`, épingles, non-écrasement, `allowRepin`, refus d’un
  manifeste invalide, canaux IPC `humanizer:*`, carte Revue et invariants 62 outils /
  12 onglets / 21 scénarios. Les cas de contrôle repris de `tests/edits.md` servent de
  fixtures, sans embarquement fonctionnel.
- Aucun appel réseau, aucun script et aucun modèle réel ne sont nécessaires.

- `npx vitest run test/open-llm-vtuber-pack.test.ts` : catalogue de 9 éléments (5 compétences
  et 4 commandes), manifeste SHA-256, audit d’extension, absence de Live2D, asset ou script,
  import avec 9 épingles `pack: open-llm-vtuber` et audit `open_llm_vtuber_import`,
  non-écrasement et auto-évolution inchangée, canaux `open-llm-vtuber:list` et
  `open-llm-vtuber:import`, carte Revue avec import par sélection, invariants 62 outils,
  12 onglets et 21 scénarios.

- `npx vitest run test/rag-anything-pack.test.ts` : catalogue de 10 éléments (6 compétences
  et 4 commandes), manifeste SHA-256, audit d’extension, absence de Python, LightRAG,
  MinerU, asset ou script, import avec 10 épingles `pack: rag-anything` et audit
  `rag_anything_import`, non-écrasement et auto-évolution inchangée, canaux
  `rag-anything:list` et `rag-anything:import`, carte Revue avec import par sélection,
  invariants 62 outils, 12 onglets et 21 scénarios.
