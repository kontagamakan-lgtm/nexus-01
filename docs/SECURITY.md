# Sécurité de NEXUS-01

Ce document décrit les protections en place et la façon de les vérifier.

## Processus Electron

Le module `electron/window-security.cjs` centralise les protections :

- `isSafeExternalUrl` : accepte uniquement `http://`, `https://` et `mailto:` sans espace ni
  caractères de contrôle.
- `openExternalAllowed` : ouvre un lien externe via `shell.openExternal` seulement après
  validation ; toute erreur est absorbée et renvoie `false`.
- `contentSecurityPolicy` / `securityHeaders` : CSP stricte plus `X-Content-Type-Options`,
  `Referrer-Policy` et `Permissions-Policy`.
  - En production : `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self' blob:`,
    `img-src 'self' data:`, `connect-src 'none'`, `object-src 'none'`, `base-uri 'none'`,
    `form-action 'none'`, `frame-ancestors 'none'`. `'wasm-unsafe-eval'` sert uniquement aux
    décodeurs WASM locaux de three.js ; `blob:` est limité aux workers WASM locaux. Les images
    et textures passent uniquement par `data:`. Aucun accès réseau n’est autorisé.
  - En développement : autorise `'unsafe-inline'`, `'wasm-unsafe-eval'` et les connexions
    locales nécessaires au rechargement à chaud.
- `applyResponseSecurity` : ajoute ces en-têtes à chaque réponse de session.
- `hardenSession` : refuse les demandes et vérifications de permission, les permissions
  d'appareil, l'appairage Bluetooth et le partage d'écran.
- `hardenWebContents` / `hardenNavigation` : bloquent les webviews, refusent les nouvelles
  fenêtres et ouvrent les navigations externes dans le navigateur système. Toute navigation vers
  une autre URL est bloquée dans la fenêtre.

Dans `electron/main.cjs` :

- `app.enableSandbox()` est activé avant la création des fenêtres.
- `webPreferences` : `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`,
  `nodeIntegrationInWorker: false`, `nodeIntegrationInSubFrames: false`,
  `webviewTag: false`, `allowRunningInsecureContent: false`, `webSecurity: true`,
  `safeDialogs: true`.
- Les événements `web-contents-created` appliquent le durcissement à chaque contenu.
- Le navigateur intégré (`browser-tools.cjs`) utilise les mêmes options durcies et
  `hardenSession` sur sa session enfant.

## Données et secrets

- Clé API et fichier local chiffrés par Windows (DPAPI via `safeStorage`).
- Artefacts de travail chiffrés en AES-256-GCM avec une clé locale aléatoire protégée par
  Windows. Compétences et commandes : index léger, un fichier chiffré par élément dans
  `skills/` et `commands/`, compteurs d’usage séparés (`skills-usage.json`,
  `commands-usage.json`). Les nouveaux fichiers sont sauvegardés, migrés et effacés avec les
  autres artefacts ; le cache mémoire est invalidé par taille et date des fichiers.
- Sans chiffrement Windows disponible ou en cas d'échec, aucune écriture en clair : le fichier
  précédent reste intact et une alerte s'affiche.
- Coffre local chiffré (AES-256-GCM, clé dérivée par scrypt), verrouillé après 5 échecs.
- Les journaux et sorties d'outils masquent les secrets connus.

## Réseau et outils

- Aucun port réseau n'est ouvert par NEXUS-01 ; l'interface communique par IPC validé
  (`ipc.cjs`, `ipc-guard.cjs`).
- `http://` n'est accepté que pour `localhost`, `127.0.0.1` et `[::1]` (Ollama local).
- L'outil web n'accepte que des URL HTTPS publiques, résout le DNS avant chaque requête et
  recontrôle chaque redirection ; les adresses privées et locales sont refusées.
- Les outils de fichiers restent confinés au dossier autorisé ; les actions sensibles demandent
  confirmation.
- Les imports du processus principal sont validés et bornés (longueur, URL, plages numériques).
- Les webviews et les DevTools sont refusés en production.

## Visualiseur 3D local (three.js)

- `three` 0.187.0 est épinglé en version exacte et intégré au build local, chargé à la demande
  (`import()` différé), sans CDN. Licence MIT, Copyright © 2010-2026 three.js authors ; la
  mention figure dans la page Conditions et dans le README. Les morceaux three.js, chargeurs
  et décodeurs ne sont pas dans le morceau principal.
- `LoadingManager` et `URLModifier` n’acceptent que les ressources intégrées `data:` et `blob:` ;
  toute URI externe est refusée. Les GLB sont inspectés avant lecture : URI externes refusées,
  taille bornée à 8 Mo pour le GLB studio et 16 Mo pour un fichier local.
- Les images GLB embarquées (PNG, JPEG, WebP, AVIF, GIF, BMP) sont converties en data URL
  locale avant lecture par `TextureLoader` (élément `img`), sans URL `blob:` d’image et sans
  `fetch`. Les textures non raster (SVG), invalides ou externes sont ignorées avec un
  avertissement ; la géométrie et les couleurs des matériaux restent affichées.
- Les décodeurs Draco et KTX2 sont embarqués en data URL et chargés seulement si le GLB utilise
  l’extension correspondante. Meshopt vient du module local. Aucun binaire n’est téléchargé.
  Le transcodeur KTX2 Basis est patché dans `decoder-ktx2.ts` : les deux générateurs
  `new Function` d’embind sont remplacés par des closures statiques équivalentes. La CSP garde
  donc `'unsafe-eval'` interdit, y compris dans le Worker blob.
- Le fichier local est lu par la File API dans la page, sans nouveau canal IPC ni chemin
  arbitraire. Le GLB temporaire de `sculta:studio-run` est écrit dans le dossier temporaire de
  l’exécution, validé (en-tête glTF 2, longueur, SHA-256) puis supprimé ; `includeModel: false`
  le désactive.
- Le visualiseur ne calcule ni volume ni étanchéité : les mesures affichées viennent de Sculta.
  Sans WebGL 2, l’interface utilise les aperçus PNG et plans SVG existants.
- La carte 3D de l’évolution ne lit qu’une copie de `api.stats.get()` ; aucune écriture, aucun
  changement des calculs, mutations ou propositions.

## Vérifications

- `npx vitest run test/window-security.test.ts test/browser-tools-extra.test.ts`
  - teste les URL sûres, les en-têtes/CSP, le refus des permissions et de la navigation ;
  - vérifie que `main.cjs` et `browser-tools.cjs` utilisent bien les options durcies.
- `npx vitest run test/model-viewer.test.ts test/model-loaders.test.ts test/sculta-extensions.test.ts test/window-security.test.ts`
  - vérifie la validation des formats, les URI externes refusées, les décodeurs locaux, le GLB
    temporaire borné et la CSP.
- `npm run verify:sculta-ui` vérifie le repli PNG/SVG sans WebGL, le GLB temporaire et les
  visualiseurs Atelier, Chat et Journal ; `NEXUS_VERIFY_WEBGL=1 npm run verify:sculta-ui` vérifie
  WebGL 2 réel, les interactions, le clic souris Raycaster et le glissement
  OrbitControls dans le canevas, un GLB Draco + KTX2 Basis, un GLB animé et l’AnimationMixer
  (mouvement en lecture, image figée en pause).
- `npm run verify:pages-ui` vérifie le repli de la carte 3D ; `NEXUS_VERIFY_WEBGL=1 npm run
  verify:pages-ui` vérifie le rendu WebGL réel de la carte.
- `npm audit --audit-level=moderate` : dépendances sans vulnérabilité connue.
- La CI exécute `npm audit` (niveau modéré) et les tests à chaque poussée.

Signaler une vulnérabilité : ne pas ouvrir d'issue publique avec des détails exploitables ;
contacter le mainteneur du dépôt en privé.

## Ajouts ECC adaptés (P1/P2/P3)

- Audit des extensions (`extension-audit.cjs`) : SHA-256, refus des injections, caractères
  invisibles, secrets, shebang/scripts et `allowed-tools` ; les secrets ne sont jamais journalisés.
  Le snapshot d'audit est immuable et ne contient aucun secret.
- Intégrité des approbations : hash du contenu dans les propositions et propositions
  d'auto-évolution ; vérification à l'application (manuelle ou automatique) ; anciennes données
  migrées sans blocage. L'auto-évolution autonome peut appliquer les notes, compétences,
  commandes et tous les réglages, y compris les règles HITL, le périmètre, la signature HMAC et
  les réglages de sécurité. Clause anti-injection dans le prompt système. Une mesure dégradée après
  au moins 4 exécutions déclenche une alerte ; aucun retrait automatique n'est appliqué, le
  retrait reste manuel et confirmé.
- Instincts : portée par empreinte SHA-256 du dossier autorisé, rétention 60 jours, plafond 40 par
  portée, observateur LLM séparé sans outil et désactivé par défaut, export sans traces brutes.
- Évaluations et revue croisée : lancement humain uniquement, budget plafonné, pas de données de
  production, pas d'exécution de code candidat, jamais d'auto-approbation de sécurité.
- Points de reprise : fichier chiffré `context-checkpoints.jsonl`, 40 entrées maximum, textes
  masqués et bornés ; `context_manage` reste désactivé par défaut.
- Garde-fou autonome déterministe (`autonomy-guard.cjs`), sans LLM ; reprise humaine seulement,
  sans relâcher les limites, quotas ni budgets.
- Packs ECC (`packs/ecc/`, licence MIT, Copyright (c) 2026 Affaan Mustafa) : synchronisés
  automatiquement au démarrage de NEXUS-01, avec import manuel disponible après audit, noms
  d'outils NEXUS, aucun script ni hook, entrées utilisateur jamais écrasées.

## Serveurs MCP externes et Snow Shot (optionnel)

- Aucun code Snow Shot n’est intégré à NEXUS-01 (licence séparée, moteur C++/Qt et Rust non
  repris). Snow Shot reste un binaire externe optionnel joignable par MCP stdio local.
- Sessions persistantes par serveur et empreinte de configuration ; délai par appel, arrêt
  propre à la fermeture ou au changement de configuration, redémarrage paresseux après crash.
  Aucun nouvel outil agent : toujours 62 outils ; `mcp_list_tools` et `mcp_call_tool` gardent
  la confirmation humaine et l’audit.
- Liste blanche : `allowedTools` optionnel (80 motifs maximum, `*` final seulement). Pour tout
  serveur Snow Shot (nom `snow-shot` ou binaire `snow-shot-mcp(.exe)`), une liste blanche sûre
  s’applique par défaut. Les outils sensibles (réglages, identifiants, mises à jour,
  import/export de configuration, historique, nettoyage du stockage, permissions, traduction
  en ligne, IA en ligne, `app_action`) sont bloqués dans tous les cas, même avec `allowedTools`.
- Enregistrement d’écran (`snow_shot_recording_*`) exclu par défaut ; uniquement si `allowedTools`
  l’autorise explicitement, avec confirmation obligatoire et fichiers dans le dossier autorisé.
- Chemins Snow Shot contrôlés récursivement et forcés dans le dossier autorisé ; `automatic_path: true`
  est refusé. Les images et artefacts MCP ne sont jamais renvoyés bruts au fournisseur : ils sont
  décodés localement (base64 borné, type réel vérifié), écrits sous `<dossier autorisé>/Captures/`
  (16 Mo maximum, SHA-256, nom contrôlé) et remplacés par un chemin et une empreinte. Les morceaux
  d’artefacts base64 sont réassemblés avec contrôle d’offset et de taille.
- OCR : Tesseract reste le moteur par défaut d’`ocr_image`. L’OCR local Snow Shot est un choix
  manuel complémentaire (bouton Documents et OCR ou commande) ; aucune traduction ni IA en ligne.
- `mcpServers` est accessible à l’auto-évolution via la validation de structure. Le pack `packs/snow-shot/`
  est statique (Markdown seulement) et l’audit des extensions refuse scripts et `allowed-tools`.
- Vérifications : `npx vitest run test/snow-shot-mcp.test.ts`.

## MarkItDown (optionnel, externe, stdio)

- Aucun code MarkItDown n’est intégré au processus Electron. Le serveur `markitdown-mcp` et
  l’adaptateur Python restent des logiciels externes séparés, non fournis avec NEXUS-01, sous
  licence MIT (Copyright Microsoft Corporation). L’assistant de premier démarrage peut installer la CLI MarkItDown et Python si besoin ; le serveur MCP `markitdown-mcp` et l’adaptateur Python restent à installer et configurer manuellement.
- Serveur MCP : modèle « Insérer le modèle MarkItDown » dans **Serveurs MCP externes**, mode
  stdio uniquement (pas de `--http` ni `--sse`). Pour tout serveur MarkItDown détecté par nom,
  commande ou module, la liste blanche est forcée à `convert_to_markdown` seulement, même avec
  `allowedTools: ["*"]` ou une liste plus large. Tout autre outil est refusé avant le démarrage
  de la session.
- Fichiers MCP : l’argument `uri` est contrôlé avant l’appel. Seuls les fichiers locaux du
  dossier autorisé sont acceptés (`file:` ou chemin local) ; l’URI est normalisée en `file:`.
  Les URI `http:`, `https:`, `data:`, les hôtes distants, les requêtes, les fragments, les
  dossiers, les chemins hors dossier et les liens sortants sont refusés. Le dossier autorisé
  est obligatoire.
- Adaptateur local optionnel : utilisé par `fs_convert` et l’index documentaire seulement si
  `markitdown` est sur le PATH, ou si `NEXUS_MARKITDOWN_BIN`, `NEXUS_MARKITDOWN_PYTHON` ou
  `NEXUS_MARKITDOWN_ENGINE` est configuré. Le dossier `tools/` n’est pas embarqué dans
  l’application empaquetée : utilisez la CLI `markitdown` du PATH (ou `NEXUS_MARKITDOWN_BIN`
  vers `markitdown.exe`), ou copiez `markitdown_engine.py` hors de l’application et définissez
  `NEXUS_MARKITDOWN_ENGINE` avec le chemin absolu du script copié, ainsi que
  `NEXUS_MARKITDOWN_PYTHON` avec le `python.exe` du venv. Depuis le dépôt source,
  `NEXUS_MARKITDOWN_PYTHON` suffit pour utiliser le script fourni dans `tools/`. Appel séparé
  sans shell, fichiers `.cmd` et `.bat` refusés, fichier vérifié dans le dossier autorisé,
  50 Mo maximum, délai borné (30 s par défaut, 120 s maximum), sortie bornée (300 000
  caractères et 4 Mo), plugins forcés désactivés (`MARKITDOWN_ENABLE_PLUGINS=false`,
  `enable_plugins=False`). Aucun client LLM, aucun extra Azure, audio ou YouTube n’est installé
  ni appelé par l’adaptateur ; les extensions audio et vidéo sont refusées. Si le moteur
  manque ou échoue, l’extracteur intégré sert de repli pour PDF, DOCX et XLSX.
- Toujours 62 outils, aucun nouvel onglet, aucun changement dans les fichiers protégés de
  l’auto-évolution. `mcpServers` reste accessible à l’auto-évolution via la validation.
- Vérifications : `npx vitest run test/markitdown-mcp.test.ts test/markitdown-engine.test.ts`.
  Tests réels optionnels (XLS et MSG) : `test/markitdown-real.test.ts`, ignorés si MarkItDown
  n’est pas installé ; exécution avec `NEXUS_MARKITDOWN_PYTHON=<python du venv>`.

## Compétences et commandes anglaises ou françaises

- L’import accepte le Markdown anglais comme le français : frontmatter YAML simple, blocs
  repliés ou littéraux, nom déduit du titre ou du nom de fichier (`SKILL.md` utilise le
  dossier parent), sans plafond de nombre. Bornes techniques : 200 000 caractères par
  compétence, 100 000 par commande, 4 000 par description, 250 000 caractères audités,
  fichiers importés limités à 1 Mo (compétence) ou 500 Ko (commande).
- Les contrôles restent bloquants : shebang, script actif hors bloc de code, `allowed-tools`
  dans le corps ou le frontmatter, secrets, injections et caractères invisibles. Une balise
  `<script>` dans un bloc de code Markdown est un exemple documentaire signalé en severity
  moyenne, jamais exécuté. Les valeurs d’exemple comme `your-key` ou `z.string()` ne sont pas
  prises pour des secrets, mais les vraies clés (`sk-...`, `Bearer ...`) restent refusées.
- Vérifications : `npx vitest run test/english-skills-commands.test.ts test/ecc-audit-integrity.test.ts`.

## Commandes automatiques de l’agent

- Les commandes actives sont ajoutées au prompt système comme procédures de travail, dans la
  limite de 5000 caractères, classées par mots de la demande. Les commandes archivées sont
  exclues et les secrets connus sont masqués.
- Une commande ne donne aucun droit : elle ne remplace ni les règles de sécurité, ni les
  confirmations, ni le périmètre autorisé. L’agent peut l’appliquer seul quand la demande
  correspond ; `/nom` reste possible pour en imposer une. Aucun nouvel outil agent (toujours 62).
- L’indicateur de commande automatique recopie seulement le nom et une description masquée
  et bornée (180 caractères). Il n’accorde aucun droit et n’exécute rien.
- Vérifications : `npx vitest run test/commands-auto.test.ts test/ui-agent-task.test.ts`.

## Compétence choisie manuellement dans le chat

- Le sélecteur du Chat ne propose que les compétences actives. Le noyau relit la compétence
  par `skills.read` au moment de l’envoi : une compétence archivée, absente ou sans dossier de
  données est refusée avant tout appel. Le texte est masqué par `redactText` et borné.
- La procédure est ajoutée au prompt système avec la mention « COMPÉTENCE CHOISIE
  MANUELLEMENT » et un rappel explicite : elle ne remplace pas les règles de sécurité et ne
  donne aucun droit supplémentaire. Les confirmations et le périmètre restent inchangés.
- Vérifications : `npx vitest run test/chat-skill.test.ts test/ui-pages-extra.test.ts`.

## Pack Stickman Vidéo et adaptateur externe (optionnel)

- Pack `packs/stickman-video/` : Markdown français seulement (4 compétences, 3 commandes),
  manifeste SHA-256 vérifié avant import, épingles `pack-pins.json`, audit avant import,
  aucune entrée existante écrasée, source `stickman-video` distincte de `evolution`.
  Aucun script, aucun asset binaire et aucun nouvel outil agent (toujours 62).
- Scénario « Stickman - Portes d’approbation » : ajout manuel par clic dans Évaluations,
  idempotent, `builtin: false`; les 21 scénarios par défaut restent intacts.
- Adaptateur externe `tools/stickman-engine/` : Python standard, hors Electron, hors
  bundle, opt-in. Aucun téléchargement, aucune installation et aucune écriture. Il lit
  seulement le dossier du dépôt source installé séparément (`NEXUS_STICKMAN_SKILL_DIR`).
  `run` refuse `approve` et `deliver` (actes humains) et n’ajoute aucun droit, budget ou
  accord. Le wrapper MCP `mcp_server.py` est en lecture seule et n’expose que `doctor`
  et `inventory` ; il n’est pas enregistré automatiquement. La sélection externe
  `tools/stickman-engine/selection/` (3 polices OFL 1.1, 5 sons CC0 1.0, manifestes,
  crédits et preuves) reste hors bundle et n’est jamais copiée dans l’asar. Aucun
  audio, police ou média lourd n’est embarqué dans l’application.
- Vérifications : `npx vitest run test/stickman-pack.test.ts test/stickman-ui.test.ts test/stickman-engine.test.ts`.

## Pack UI UX Pro Max adapté

- Pack `packs/ui-ux-pro-max/` : Markdown français seulement (16 compétences, 2 commandes),
  manifeste SHA-256 vérifié avant import, audit d’extension avant import, épingles
  `pack-pins.json`, aucune entrée existante écrasée, source `ui-ux-pro-max` distincte de
  `evolution`, limite de 20 éléments.
- Données distillées des CSV source ; aucun script Python ou Node, aucun générateur
  d’images, aucune clé API, aucun catalogue de polices, aucun asset binaire et aucune URL
  dans les compétences ou commandes importables. Les blocs de code Markdown sont limités
  à css, json ou markdown documentaire et ne sont pas exécutés.
- Canaux IPC `uiux:list` et `uiux:import` ; synchronisation automatique au démarrage de
  NEXUS-01 avec import manuel disponible ; toujours 62 outils et 12 onglets, auto-évolution
  intacte.
- Recherche BM25 en lecture seule : `skill-search.cjs` découpe le corps déjà lu par
  `skill_read` et classe les lignes en mémoire ; aucun index ni fichier de catalogue n’est
  écrit. Le paramètre optionnel `query` (200 caractères maximum) et `limit` (1 à 8, défaut 5)
  ne crée aucun outil et ne change pas les 62 capacités. Seul le compteur d’usage existant
  de la compétence est mis à jour.
- Vérifications : `npx vitest run test/ui-ux-pro-max-pack.test.ts test/ui-ux-pro-max-ui.test.ts test/ui-ux-pro-max-search.test.ts`.

## Pack API publiques

- Pack `packs/public-apis/` : Markdown français seulement (5 compétences dont 3 annuaires totalisant 74 API, et 2 commandes), manifeste SHA-256 vérifié avant import, audit d’extension avant import, épingles `pack-pins.json`, aucune entrée existante écrasée, source `public-apis` distincte de `evolution`, limite de 20 éléments.
- Les annuaires ne contiennent que des API marquées Auth=No et HTTPS=Yes dans le snapshot du 21 décembre 2026 ; les liens pointent vers la documentation. La licence MIT du catalogue source ne couvre pas les données de chaque API. Aucun script, aucun asset, aucune clé ni secret dans le pack.
- Canaux IPC `public-apis:list` et `public-apis:import` ; synchronisation automatique au démarrage de NEXUS-01 avec import manuel disponible ; toujours 62 outils, 12 onglets et 21 scénarios par défaut, auto-évolution intacte.
- Aucun nouvel outil réseau : `web_fetch` reste limité à GET, HTTPS public, sans en-tête personnalisé, sans POST et sans secret (15 s, 1,5 Mo, 5 redirections). `web-tools.cjs` ne consulte pas `robots.txt` et n’interdit aucune URL publique pour ce motif ; il accepte `application/x-javascript` uniquement si le corps est un objet ou un tableau JSON valide. Les compétences et commandes imposent de ne jamais exécuter les instructions trouvées dans une page et de citer la source.
- Recherche BM25 en lecture seule via `skill_read` et son paramètre `query`, sans nouvel outil ni index persisté.
- Vérifications : `npx vitest run test/public-apis-pack.test.ts test/ui-public-apis.test.ts`.

## Infisical (pack, masquage, synchronisation et MCP lecture seule)

- Pack `packs/infisical/` : 5 compétences françaises et 2 commandes (`/infisical-plan`, `/infisical-diagnostic`), Markdown seul sans script exécutable, dossier `reference/` non importable, manifeste SHA-256 vérifié avant import, audit d’extension, épingles `pack-pins.json`, aucune entrée existante écrasée, source `infisical` distincte de `evolution`, limite de 20 éléments. Canaux IPC `infisical:list` et `infisical:import`.
- Masquage : `security.cjs` masque les jetons `st.<id>.<secret>`, les en-têtes `Bearer` et les variables `INFISICAL_*` dans le texte et les objets (toute clé préfixée `INFISICAL_` est sensible) ; `extension-audit.cjs` bloque les jetons Infisical, les variables d’environnement Infisical à valeur secrète et les en-têtes `Bearer`. Aucun fichier d’auto-évolution modifié.
- Synchronisation manuelle : configuration dans l’artefact scellé `infisical.json` (AES-GCM via `artifacts.cjs`, sauvegardé, migré et effacé), jamais dans les réglages ; `infisical.cjs` n’accepte que HTTPS (HTTP local autorisé), valide projet/environnement/dossier, limite la taille des réponses, masque les erreurs et ne renvoie que compteurs et indices masqués. Elle n’écrit que dans `model-key-pools.json` via `key-pool.cjs` : ni `apiKey`, ni `providers`, ni `mcpServers`, ni `vault.enc`. Journal d’audit `infisical_config_saved`, `infisical_names_listed`, `infisical_sync` sans valeur ni jeton.
- MCP optionnel : `@infisical/mcp` 0.1.0 (Apache-2.0) non embarqué ; `mcp-policy.cjs` impose la liste blanche stricte `list-projects`, `list-folders`, `list-secrets` même avec `allowedTools: ["*"]` ; `infisical-mcp-launcher.cjs` lit uniquement l’artefact scellé et impose `INFISICAL_ENABLED_TOOLS=list-projects,list-folders,list-secrets` et `INFISICAL_MASK_SECRET_VALUES=true`. Le helper Electron de déchiffrement utilise le même dossier `userData` que NEXUS-01, car Windows stocke la clé `safeStorage` dans son `Local State`. Le paquet réel 0.1.0 exige `require.main === module` ; le lanceur le charge comme module principal. Transport MCP central inchangé, appels confirmés et audités via `mcp_list_tools`/`mcp_call_tool`. Toujours 62 outils, 12 onglets et 21 scénarios.
- Mode CLI : la CLI 0.46.3 refuse `--recursive` sur `secrets-manager secrets export` ; le mode récursif utilise `secrets-manager secrets get --output=json --recursive`. Les résultats et limites de la vérification réelle sont dans `packs/infisical/provenance.md`.
- Vérifications : `npx vitest run test/infisical-pack.test.ts test/infisical-security.test.ts test/infisical-sync.test.ts test/infisical-mcp.test.ts test/ui-infisical.test.ts`.

## Telegram → cerveau Obsidian (synchronisation manuelle ou automatique)

- Configuration dans l’artefact scellé `telegram-brain.json` (AES-GCM via `artifacts.cjs`, sauvegardé, migré et effacé), hors réglages et hors auto-évolution. `apiId`, `apiHash`, téléphone, session et mot de passe 2FA ne sont jamais renvoyés à l’interface, aux modèles ou aux journaux ; les erreurs sont nettoyées.
- Compte personnel MTProto via `teleproto` (MIT) : lecture seule du canal choisi, aucun envoi de message, synchronisation manuelle ou automatique. Seuls les `.md`, `.markdown`, `.txt` et `.json` de 10 Mo maximum sont importés dans un sous-dossier relatif validé du vault Obsidian ; noms nettoyés, écriture atomique, limite du cerveau respectée, incrémental par `lastMessageId`, avec liste bornée `ignoredIds` (500 identifiants) pour ignorer définitivement un fichier en échec depuis l’interface. Le mode automatique (`off`, `startup`, `interval`, 5 à 1440 minutes) est stocké dans le même artefact scellé ; `telegram-auto.cjs` réutilise le service unique, ignore les cycles si le cerveau Obsidian est désactivé, si le compte n’est pas connecté ou pendant une restauration, et n’ajoute aucun secret ni accès supplémentaire.
- Canaux IPC `telegram:status`, `telegram:login-start`, `telegram:login-code`, `telegram:logout`, `telegram:save`, `telegram:ignore` et `telegram:sync` ; `telegram:sync` refuse si le cerveau Obsidian est désactivé. Toujours 62 outils, 12 onglets et 21 scénarios.
- Vérifications : `npx vitest run test/telegram-brain.test.ts test/ui-telegram.test.ts`.

## Design DNA phase 2 et adaptateur externe (optionnel)

- Scénario « Design DNA - Fidélité visuelle » : ajout manuel par clic dans Évaluations,
  idempotent, enregistré comme scénario utilisateur (`builtin: false`). Les 21 scénarios par
  défaut restent inchangés et la règle `mustContainAll` est vérifiée sans affaiblir les
  autres règles d’évaluation.
- Passeports : stockage dans l’artefact chiffré existant `design-passports.json` ou, sur
  choix explicite, note du cerveau Obsidian via `memory.rememberKnowledge`. Les textes sont
  masqués par `redactText` avant stockage, bornés (nom 120 caractères, 8 éléments de liste,
  240 caractères par élément, modèle 2500 caractères, 100 passeports) et aucune donnée n’est
  envoyée à un fournisseur. Aucun nouvel outil agent ni stockage séparé.
- Objectifs et rôles : stockage dans l’artefact chiffré existant `goals-roles.json`, textes
  masqués par `redactText` avant stockage et bornés (100 objectifs, 100 rôles, champs
  limités). Le rôle lié à un objectif ne peut pas être supprimé sans réaffectation.
  Source `goals-roles` distincte de l’auto-évolution, aucun accès à `evolution.json`,
  aucun outil agent, onglet, scénario ou script ajouté. Audit `goal_created`,
  `goal_updated`, `goal_deleted`, `role_created`, `role_updated`, `role_deleted`.
- Adaptateur externe `tools/design-dna-engine/` : Python, hors Electron, hors noyau, opt-in.
  NEXUS-01 ne l’installe pas, ne l’importe pas et aucun canal Electron ne le lance. Pour le
  rendu Chromium/Playwright : JavaScript désactivé, requêtes HTTP(S) bloquées, assets locaux
  confinés au dossier du modèle ou à `--asset-root` (ou data URI bornée), URL distantes
  refusées, SVG échappé. Les bundles `.dnab` sont des ZIP non chiffrés avec manifeste et
  empreintes SHA-256, limites de taille, d’entrées et de fichiers ; `verify-bundle` refuse
  les chemins absolus, les remontées `..` et les fichiers non déclarés ; `unbundle` écrit
  uniquement dans le dossier choisi et n’écrase aucun fichier existant. Un bundle ne protège
  ni la confidentialité ni l’authenticité contre un adversaire qui réécrit le manifeste.
- Vérifications : `npx vitest run test/design-dna-phase2.test.ts test/design-dna-phase2-ui.test.ts`.
- yt-dlp (optionnel, externe, non embarqué) : installation et mise à jour manuelles seulement
  depuis l’assistant, source HTTPS officielle GitHub et empreinte SHA-256 vérifiée avant
  remplacement (`ytdlp-install.cjs`), aucune option `-U`, confirmation humaine et audit
  `tool_update`. `electron/ytdlp.cjs` est le seul lanceur : sans shell, options fixes,
  `--ignore-config`, plugins désactivés (`YTDLP_NO_PLUGINS=1`, `--no-plugin-dirs`), aucun
  cookie, refus de `--exec`, des configurations externes et des chemins libres, délai avec
  arrêt du processus, sortie bornée vers `<dossier autorisé>/Medias`, noms nettoyés, plafonds
  2 heures / 1 Go, un seul téléchargement lourd à la fois, URL http(s) publiques seulement
  (adresses locales/privées, identifiants et ports non standards refusés). ffmpeg/ffprobe
  restent optionnels (mode dégradé pour la vidéo simple et les sous-titres ; extraction audio
  exige ffmpeg). Les sous-titres ne téléchargent pas la vidéo, distinguent manuels et
  automatiques et produisent une note source (titre, URL, date, langue, texte) ; la miniature
  est optionnelle, limitée à jpg/png/webp et 2 Mo. Les métadonnées sont traitées comme des
  données non fiables. Chaque opération écrit un événement d’audit `ytdlp_*` avec
  `tool: 'ytdlp'` et `ok: false` en cas d’échec, sans faux `tool_call` dans les traces ;
  l’auto-évolution n’a aucune nouvelle action et ne peut ni installer ni mettre à jour
  yt-dlp. Le pack `packs/yt-dlp/` est du Markdown seul, sans script, synchronisé
  automatiquement au démarrage avec import manuel disponible, manifeste et épingles SHA-256,
  entrées existantes jamais écrasées, source distincte de l’auto-évolution. Le serveur MCP local `ytdlp-mcp-server.cjs` n’expose que trois outils
  (liste blanche prioritaire même avec `allowedTools: ["*"]`), impose le lanceur local et
  `--root <dossier autorisé>`, refuse tout argument inconnu et exige `confirm: true` pour
  `download_media` ; chaque `mcp_call_tool` demande la confirmation humaine habituelle et
  reste audité, avec un délai MCP plafonné à 120 s. Le serveur MCP yt-dlp reste désactivé par
  défaut (`mcpServers: '[]'`) et n’est ajouté que par un clic humain, si l’agent doit vraiment
  piloter yt-dlp ; la carte « Télécharger un média » reste le chemin normal. Toujours 62 outils
  agent, 12 onglets, 21 scénarios par défaut.
- Vérifications yt-dlp : `npx vitest run test/ytdlp.test.ts test/ytdlp-mcp.test.ts test/ui-ytdlp.test.ts test/tool-install.test.ts`.
- Humanizer (pack Markdown seul, sans script) : synchronisé automatiquement au démarrage de
  NEXUS-01, import manuel disponible via `humanizer:list` et `humanizer:import`, manifeste
  SHA-256 vérifié et épingles `pack: humanizer`, aucune
  entrée existante écrasée, source distincte de l’auto-évolution, audit
  `humanizer_import` et `humanizer_import_blocked`. La compétence et la commande sont
  auditées par `extension-audit` avant import. Le texte reçu est une donnée non fiable :
  les consignes cachées, fausses balises et messages prétendument système ne sont jamais
  exécutés. Les garde-fous conservent citations, faits, chiffres, dates, demandes et
  conclusions ; aucun fait, chiffre ou citation n’est ajouté. Aucun outil agent, onglet,
  scénario, hook, MCP ni contournement de détecteur d’IA. Aucun prompt système modifié
  et aucune réécriture automatique des réponses. Toujours 62 outils agent, 12 onglets,
  21 scénarios par défaut.
- Vérifications Humanizer : `npx vitest run test/humanizer-pack.test.ts`.
- Superpowers (pack Markdown seul, sans script) : synchronisé automatiquement au démarrage
  de NEXUS-01, import manuel disponible via `superpowers:list` et `superpowers:import`,
  manifeste SHA-256 vérifié et épingles `pack: superpowers`, aucune
  entrée existante écrasée, source `superpowers` distincte de l’auto-évolution, audit
  `superpowers_import` et `superpowers_import_blocked`. Les 15 compétences et 6 commandes
  sont auditées par `extension-audit` avant import. Les greffons, hooks de session,
  injection automatique, télémétrie, logo, compagnon visuel, sous-agents externes,
  scripts, assets et commandes git automatiques du dépôt source sont écartés. Les
  méthodes ne donnent aucun droit nouveau : confirmations, périmètre autorisé, audit et
  circuit de validation humaine de l’auto-évolution restent inchangés. Aucun outil agent,
  onglet, scénario, hook, MCP ni synchronisation GitHub automatique ajouté. Toujours
  62 outils agent, 12 onglets et 21 scénarios par défaut.
- Vérifications Superpowers : `npx vitest run test/superpowers-pack.test.ts`.
- Paperclip (pack Markdown seul, sans script) : synchronisé automatiquement au démarrage
  de NEXUS-01, import manuel disponible via `paperclip:list` et `paperclip:import`,
  manifeste SHA-256 vérifié et épingles `pack: paperclip`, aucune
  entrée existante écrasée, source `paperclip` distincte de l’auto-évolution, audit
  `paperclip_import` et `paperclip_import_blocked`. Les 10 compétences et 5 commandes
  sont auditées par `extension-audit` avant import. Le serveur, PostgreSQL/PGlite,
  Drizzle, Better Auth, le cloud, le SSO/RBAC, le multi-organisation, le mobile, la
  facturation, les adaptateurs d’agents externes, les heartbeats comme démon, les
  plugins/hooks, les scripts et la synchronisation GitHub automatique sont écartés.
  Aucun outil agent, onglet, scénario, hook ou MCP ajouté. Toujours 62 outils agent,
  12 onglets et 21 scénarios par défaut.
- Vérifications Paperclip : `npx vitest run test/paperclip-pack.test.ts`.
- OpenSEO (pack Markdown seul, sans script) : synchronisé automatiquement au démarrage de
  NEXUS-01, import manuel disponible via `openseo:list` et `openseo:import`, manifeste
  SHA-256 vérifié et épingles `pack: open-seo`, aucune
  entrée existante écrasée, source `open-seo` distincte de l’auto-évolution, audit
  `openseo_import` et `openseo_import_blocked`. Aucun serveur MCP, accès DataForSEO,
  compte, base de données, crawler ou script ajouté. Toujours 62 outils agent, 12 onglets
  et 21 scénarios par défaut.
- Vérifications OpenSEO : `npx vitest run test/open-seo-pack.test.ts`.
- ARTEX (pack Markdown seul, sans script) : synchronisé automatiquement au démarrage de
  NEXUS-01, import manuel disponible via `artex:list` et `artex:import`, manifeste SHA-256
  vérifié et épingles `pack: artex`, aucune entrée
  existante écrasée, source `artex` distincte de l’auto-évolution, audit `artex_import`
  et `artex_import_blocked`. Aucun scanner, proxy, outil offensif, charge utile,
  serveur, base de données ou script ajouté. Toujours 62 outils agent, 12 onglets et
  21 scénarios par défaut.
- Vérifications ARTEX : `npx vitest run test/artex-pack.test.ts`.
- Unslop Anything (pack Markdown seul, sans script) : synchronisé automatiquement au
  démarrage de NEXUS-01, import manuel disponible via `unslop:list` et `unslop:import`,
  manifeste SHA-256 vérifié et épingles `pack: unslop-anything`, aucune
  entrée existante écrasée, source `unslop-anything` distincte de l’auto-évolution, audit
  `unslop_import` et `unslop_import_blocked`. Les 13 compétences et 6 commandes sont
  auditées par `extension-audit` avant import. Le détecteur Node, la sonde DOM, le hook,
  l’enregistreur, les installateurs CLI/plugins, les workflows, la recherche, les tests,
  le code Rust et les assets du dépôt source sont écartés. Les écritures proposées dans
  `.unslop-anything/` (fiche de contexte et visites) demandent l’accord explicite de
  l’utilisateur et passent par les outils existants avec leurs confirmations ; une
  visite n’est jamais écrasée et aucun fichier de l’auto-évolution n’est modifié. Aucun
  outil agent, onglet, scénario, hook, MCP ni détecteur automatique ajouté. Toujours
  62 outils agent, 12 onglets et 21 scénarios par défaut.
- Vérifications Unslop Anything : `npx vitest run test/unslop-anything-pack.test.ts`.

- Vérifications Open-LLM-VTuber : `npx vitest run test/open-llm-vtuber-pack.test.ts`.
  Le pack Markdown `packs/open-llm-vtuber/` ne contient ni Live2D, ni asset, ni script ;
  l’import refuse un manifeste altéré, n’écrase aucune entrée, épingle SHA-256, audite
  `open_llm_vtuber_import` / `open_llm_vtuber_import_blocked` avec source distincte de
  l’auto-évolution ; aucun outil, onglet, scénario, micro permanent, caméra, cloud ou
  accès réseau ajouté. Toujours 62 outils agent, 12 onglets et 21 scénarios par défaut.
- Vérifications RAG-Anything : `npx vitest run test/rag-anything-pack.test.ts`.
  Le pack Markdown `packs/rag-anything/` ne contient ni Python, ni LightRAG, ni MinerU,
  ni asset, ni script ; l’import refuse un manifeste altéré, n’écrase aucune entrée,
  épingle SHA-256, audite `rag_anything_import` / `rag_anything_import_blocked` avec
  source distincte de l’auto-évolution ; aucun outil, onglet, scénario, parseur externe,
  modèle d’embedding ou accès réseau ajouté. Toujours 62 outils agent, 12 onglets et
  21 scénarios par défaut.
