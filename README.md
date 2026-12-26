# NEXUS-01

Application Windows pour comparer plusieurs modèles d'IA sur une même demande.

Vous posez une question. L'application l'envoie à plusieurs modèles en parallèle, note les
réponses, en retient une et enregistre les scores. Un cycle d'optimisation ajuste ensuite les poids
et les températures des modèles.

## Aperçu

| Console | Chat |
| --- | --- |
| ![Console](docs/screenshots/console.png) | ![Chat](docs/screenshots/chat.png) |

Autres captures dans `docs/screenshots/` : modèles, évolution, journal, paramètres, conditions et confidentialité.

## Ce que l'application fait vraiment

- Elle appelle votre fournisseur via l'API OpenAI (`/chat/completions`). Aucune réponse n'est inventée.
- Elle affiche le texte au fur et à mesure : chaque réponse arrive en flux, modèle par modèle.
  Un bouton « Arrêter » coupe le flux et garde le texte déjà reçu.
- Le chat garde le fil : les 10 derniers messages accompagnent chaque nouvelle question.
- Le fichier local est chiffré par Windows (DPAPI). Sans chiffrement Windows, l'application ne l'écrit pas en clair : elle garde les données en mémoire et prévient qu'elles ne seront pas enregistrées.
- Les artefacts de travail (exécutions, traces, audit, index, mémoire projet, propositions, plannings, métriques, budget, auto-évolution, autonomie, notifications, transactions, captures, journal du coffre, journal technique) sont chiffrés en AES-256-GCM avec une clé locale aléatoire, elle-même protégée par Windows. Sans chiffrement Windows, ils ne sont pas écrits en clair.
- Elle note les réponses avec un modèle juge. Sans juge disponible, elle le dit et utilise une
  estimation basée sur la latence et la longueur (`score_source: heuristique`).
- Elle stocke les tâches, messages, scores et réglages dans un fichier local.
- Le cycle d'optimisation modifie des paramètres locaux (poids, température, génome). Il ne
  réentraîne aucun modèle.
- En mode expert, chaque modèle garde sa température ; top_p 0,9 et pénalités 0 s'ajoutent.
  La sortie monte à 4096 jetons en tâche et en chat ; hors mode expert, la limite est de
  1400 jetons. Le juge garde 500.
- La page **Agent** ajoute une boucle ReAct avec 62 outils classés : fichiers, web,
  navigateur, documents, OCR, coffre, shell, évolution, propositions, CAO 3D Sculta,
  impression 3D et serveurs MCP externes.
- L'agent lit les fichiers et les images de votre dossier autorisé. Les documents et les
  images sont convertis en texte localement (extraction ou OCR) avant utilisation.

## Ce que l'application ne fait pas

- Pas de compte, pas de serveur NEXUS-01, pas de télémétrie.
- Pas d'envoi de fichiers bruts au fournisseur : documents et images passent par
  l'extraction locale ou l'OCR.
- Pas de clé API fournie : vous devez en saisir une.

## Outils externes au premier démarrage

Au premier démarrage, NEXUS-01 détecte les outils externes (Hex, Sculta, Snow Shot,
Tesseract, Magnitude, MarkItDown, Infisical) et affiche leur statut. Le bouton « Installer les
outils manquants » lance, après clic explicite et avec UAC si nécessaire, les installations
suivantes : scripts PowerShell officiels en HTTPS pour Hex, Sculta et Magnitude, paquets winget
pour Snow Shot, Tesseract et Infisical, environnement Python isolé avec la CLI MarkItDown.
Sculta Print est installé automatiquement avec cargo quand Rust (`rustc`) et cargo sont
détectés ; sinon l’assistant affiche clairement la commande officielle
`cargo install --git https://github.com/wrong-nebula/sculta sculta-print` à exécuter. Obsidian
n’est pas géré par cet assistant et garde son bouton distinct. Aucune installation silencieuse,
aucun outil hors catalogue, aucun shell, sortie et délai bornés ; chaque outil peut être relancé
individuellement en cas d’échec. Après le premier démarrage, le bouton « Relancer l’assistant
d’installation des outils externes » dans **Paramètres** rouvre le même assistant pour vérifier
les outils et installer ceux qui manquent. Vérifications : `npx vitest run test/tool-install.test.ts`.

## Agent NEXUS-01

La page **Agent** comporte 12 onglets : Tâche et autonomie, Planification, Mémoire projet,
Coffre, Documents et OCR, Propositions, Compétences et options, Instincts, Évaluations, Revue,
Traces et audit, Atelier 3D.

Ajouts ECC adaptés (licence MIT, Copyright (c) 2026 Affaan Mustafa, github.com/affaan-m/ECC) :
instincts par projet avec observateur LLM séparé et désactivé par défaut ; harnais d’évaluation
local (1–3 essais, budget plafonné, rapport lié à une proposition) ; audit des extensions et
intégrité des approbations par hash SHA-256 ; revue des compétences et commandes avec
archivage ou fusion après clic humain ; points de reprise chiffrés et suggestion vers 75–80 %
du budget de contexte ; garde-fou déterministe des boucles autonomes ; revue croisée
multi-modèles optionnelle par proposition ; catalogue ECC synchronisé automatiquement au démarrage, avec import manuel toujours disponible (`packs/ecc/`) ;
21 scénarios d’évaluation réels par défaut (dont « Snow Shot et OCR local », plafond 50, 25 par exécution).
Aucun outil agent supplémentaire : toujours 62 outils.

Tous les packs Markdown locaux de `packs/` sont synchronisés automatiquement au démarrage (25 packs, 288 éléments : 204 compétences et 84 commandes) sans écraser les entrées existantes. L’utilisateur n’a donc plus à les importer à la main. Le catalogue et l’import manuel restent disponibles dans l’onglet **Revue** pour consulter, réimporter ou réparer un élément, avec audit d’extension et épingles SHA-256 dans `pack-pins.json`. Quand deux packs utilisent le même nom, le premier garde son nom et le suivant reçoit un alias suffixé par sa source (par exemple `gouvernance-et-limites-autohedge` ou `redaction-competences-superpowers`) ; si le nom est déjà utilisé par l’auto-évolution, l’entrée existante est conservée et le pack reçoit un alias suffixé par sa source (par exemple `methode-autohedge-autohedge`). Les deux versions restent lisibles avec `skill_read`. Aucune synchronisation GitHub automatique n’a lieu : seuls les packs locaux sont lus. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Ajouts inspirés de Decepticon (concepts et contrats, licence Apache-2.0 pour le pack Enquête) :
sorties d’outils enveloppées comme contenus non fiables avec détecteur d’injection journalisé ;
politique HITL déclarative allow/deny/redirect ; contrat de périmètre unique en mode observation
ou blocage fail-closed ; signature HMAC locale facultative de l’audit ; boucle vaccin qui
propose une évaluation ou un instinct après chaque refus, injection détectée ou erreur répétée
(validation humaine obligatoire, aucune application automatique) ; plan OPPLAN par exécution ;
registre de preuves révocables ; vérificateur de conclusions ; profils de modèles eco/max/test ;
graphe de compétences léger ; audit du corpus ; liens de connaissances locaux ; pack
`packs/enquete/` (cadrage, rapport, preuves), licence Apache-2.0 et `NOTICE.md`, avec manifeste
et épingles SHA-256. Il est synchronisé automatiquement au démarrage et reste importable manuellement dans le catalogue du pack ECC, onglet
**Revue** ; les contrôles de sécurité sont plus bas via « Ouvrir les contrats de sécurité ».
Toujours 62 outils.

Un pack AAS adapté (`packs/aas/`, 14 compétences françaises) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue
avec import manuel de l’onglet **Revue** : rédaction de compétences, évaluation d’agent et rapports,
preuves d’exécution, régression de prompt, rapports et relais, audit d’extension externe,
leçons de session, suggestions de compétences, shell Windows, audit d’accessibilité, boucles
bornées et contrats de reprise. Les licences des sources sont détaillées dans `NOTICE.md`
(CC BY 4.0 pour les adaptations et textes AAS, MIT, Apache-2.0, CC0-1.0 pour les sources
correspondantes). La source `recallmax` (fiche `relais-contexte`) n’a pas de licence établie.
Markdown seul, sans script ni hook ; manifeste et épingles SHA-256.
L’auto-évolution reste inchangée et aucun outil agent n’est ajouté : toujours 62 outils.

Un pack Design DNA adapté (`packs/design-dna/`, licence MIT, Copyright (c) 2026 OzyAcc)
est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 5 compétences françaises
(`scan-design-preuve`, `modele-scene-design`, `verification-fidelite-visuelle`,
`adaptation-sans-derive`, `cycle-vie-modele-design`) et la commande `/design-dna`.
Les méthodes séparent les statuts de preuve et n’ajoutent aucun moteur de rendu ni
nouvel outil. Markdown seul, sans script ni hook ; manifeste et épingles SHA-256 dans
`pack-pins.json`. L’auto-évolution reste inchangée : toujours 62 outils.

Phase 2 Design DNA : le scénario « Design DNA - Fidélité visuelle » s’ajoute aux scénarios
utilisateur par un clic dans l’onglet **Évaluations** (jamais dans les 21 scénarios par
défaut) et vérifie les statuts observé, mesuré, déduit et inconnu. Les passeports de modèles
sont enregistrés dans les artefacts chiffrés existants ou, sur demande, comme note du cerveau
Obsidian, puis listés et recherchés par mots dans l’onglet **Revue**. Un adaptateur Python
externe optionnel (`tools/design-dna-engine/`, Pillow, numpy, Playwright/Chromium) reste hors
Electron et hors noyau : lancé à la main, il mesure, compare des pixels, exporte un SVG, rend
un PNG et crée ou vérifie des bundles `.dnab` non chiffrés. NEXUS-01 ne l’installe pas et ne
le lance pas ; toujours 62 outils et 12 onglets.

Un pack Stickman Vidéo adapté (`packs/stickman-video/`, licence MIT pour le code,
Copyright (c) 2026 Stickman Video Director contributors, médias sous licences séparées)
ajoute 4 compétences françaises (`cadrage-video-stickman`, `preview-validation-video`,
`audio-licences-video`, `miniatures-publication-video`) et 3 commandes (`/video-stickman`,
`/verifier-video-stickman`, `/kit-video-stickman`). Il est synchronisé automatiquement au démarrage et reste importable par sélection dans
l’onglet **Revue** avec audit et épingles SHA-256. Le scénario « Stickman - Portes
d’approbation » s’ajoute par clic dans **Évaluations**, sans modifier les 21 scénarios
par défaut. Aucun script, aucun asset lourd (ni audio, ni police, ni image) n’est embarqué.
Un adaptateur externe optionnel (`tools/stickman-engine/`, Python standard) vérifie les
prérequis, lit l’inventaire des styles et miniatures et relaie les commandes autorisées
vers une installation séparée du dépôt source ; il refuse `approve` et `deliver`. Un
wrapper MCP local en lecture seule (`stickman_doctor`, `stickman_inventory`) est fourni
séparément, hors bundle. Une sélection légère externe (`tools/stickman-engine/selection/`,
441 925 octets hors bundle) apporte 3 polices OFL 1.1 et 5 sons CC0 1.0 avec leurs
preuves de licence ; l’application n’embarque toujours aucun asset lourd. Toujours
62 outils et 12 onglets.

Un pack UI UX Pro Max adapté (`packs/ui-ux-pro-max/`, licence MIT, Copyright (c) 2024 Next Level Builder, source 2.15.0) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 16 compétences françaises (7 méthodes et 9 fiches de données distillées) et 2 commandes réécrites (`/design-plan`, `/design-review`). Les scripts Python et Node, générateurs d’images, clés API, catalogues de polices, assets binaires, CDN et services externes sont écartés. Markdown seul, sans script ni asset lourd ; manifeste et épingles SHA-256 dans `pack-pins.json`. Les fiches volumineuses s’interrogent avec l’outil existant `skill_read` et son paramètre optionnel `query` : recherche BM25 en lecture seule, sans nouvel outil ni index persisté. L’auto-évolution reste inchangée : toujours 62 outils et 12 onglets.

Un pack Infisical (`packs/infisical/`, licence MIT, Copyright (c) 2026 Infisical Inc., snapshot du 21 décembre 2026) distille en français cinq compétences (installation et CLI, Agent, API, contrôle d’accès, auto-hébergement) et deux commandes originales (`/infisical-plan`, `/infisical-diagnostic`). Il est synchronisé automatiquement au démarrage et reste importable manuellement dans l’onglet **Revue** (manifeste et épingles SHA-256, audit d’extension, source `infisical` distincte de l’auto-évolution) ; le dossier `reference/` contient les exemples CLI/Agent/MCP sans être importable et aucun script exécutable n’est inclus. Le masquage couvre les jetons `st.<id>.<secret>`, les en-têtes `Bearer` et les variables `INFISICAL_*`. La carte **Paramètres → Infisical** configure un artefact scellé `infisical.json` pour une synchronisation manuelle vers le pool de clés d’un modèle (CLI `secrets-manager secrets export --format=json` en mode simple ou API v4 avec identité machine Universal Auth en mode avancé), avec bouton dans la fenêtre de pool de clés de **Modèles** ; seuls des compteurs et indices masqués sont affichés et la synchronisation n’écrit ni dans `apiKey`, `providers`, `mcpServers` ni dans `vault.enc`. Le dépannage MCP optionnel utilise `@infisical/mcp` 0.1.0 (Apache-2.0, non embarqué), le lanceur `electron/infisical-mcp-launcher.cjs` lisant l’artefact scellé, et la liste blanche lecture seule `list-projects`, `list-folders`, `list-secrets` avec `INFISICAL_MASK_SECRET_VALUES=true` ; chaque appel reste confirmé et audité. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Des ajouts inspirés d’AFFiNE (`docs/AFFINE.md`, snapshot `canary` 0.27.5 du 21 décembre 2026) sont proposés sans embarquer le serveur ni le code natif sous licence Enterprise Edition : un pack Markdown (`packs/affine/`, licence MIT, 5 compétences françaises et 2 commandes `/affine-doc` et `/affine-plan`, modèles de documents, import automatique au démarrage, import manuel audité et épingles SHA-256, source `affine` distincte de l’auto-évolution), une palette Ctrl+K en lecture seule sur les commandes, compétences, documents, modèles et réglages existants, une recherche documentaire locale enrichie (liens, rétroliens, documents proches par recouvrement de termes, sans embeddings cloud ni 63e outil) et un POC d’éditeur de blocs local chargé à la demande dans l’onglet **Documents et OCR** avec stockage scellé `affine-docs.json`, adaptateurs Markdown/HTML/PDF et versions légères Mermaid/SVG et tableaux Markdown via le pack. Un POC séparé charge aussi le vrai `@blocksuite/affine@0.22.4` (MIT) par `lazy()` derrière le bouton « Ouvrir le POC BlockSuite » avec les modes Page, Edgeless (whiteboard) et Data View interactif, en mémoire et sans réseau : mesures vérifiées et verdict dans `docs/AFFINE.md` (chunk paresseux 6 314 978 octets / 1 494 389 octets gzip, 0 violation CSP, 0 violation axe-core sur les trois modes, chunk initial stable). La connexion MCP à un AFFiNE auto-hébergé reste documentée mais non activée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack API publiques (`packs/public-apis/`, licence MIT, Copyright (c) 2022 public-apis, snapshot du 21 décembre 2026) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 3 annuaires distillés (74 API sans clé et en HTTPS sur 87 testées : 13 API en échec retirées, 19 API auparavant bloquées par `robots.txt` remises après suppression de ce contrôle, en plus de Common Crawl et Calendrier Tempo déjà remises, DuckDuckGo Instant Answer exploitée après autorisation du type `application/x-javascript` pour un JSON valide, avec nom, lien vers la documentation, description en français, Auth, HTTPS, CORS et remarques), 2 méthodes (`methode-api-publique`, `consommer-api-publique`) et 2 commandes (`/api-publique`, `/verifier-api`). L’agent consulte les annuaires avec `skill_read` et son paramètre `query` (BM25 déjà présent). Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, audit d’extension, manifeste et épingles SHA-256, source `public-apis` distincte de l’auto-évolution, aucune synchronisation GitHub automatique. `web_fetch` reste limité à GET, HTTPS public, aucun en-tête personnalisé, aucun POST et aucun secret ; il ne consulte plus `robots.txt` et accepte `application/x-javascript` quand le corps est un objet ou un tableau JSON valide. Toujours 62 outils et 12 onglets.

Un pack Unslop Anything (`packs/unslop-anything/`, licence MIT, Copyright (c) 2026 Erkam Yaman, version 4.0.0, commit `d1f2597`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 13 compétences françaises (méthode, catalogue des signes, traitement, rapport, fiche de contexte, web, iOS, Android, piles multiplateformes, RTL, performance, profils et quatre styles prêts à l’emploi) et 6 commandes `/unslop-review`, `/unslop-treat`, `/unslop-style`, `/unslop-scan`, `/unslop-chart` et `/unslop-followup`. Il aide à diagnostiquer et corriger les interfaces qui semblent générées sans remplacer un défaut par un autre. Le détecteur Node, la sonde DOM, le hook d’édition, l’enregistreur, les installateurs CLI/plugins, les workflows, la recherche, les tests et les assets du dépôt source sont écartés : Markdown seul, sans script, sans hook et sans synchronisation GitHub. Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, manifeste et épingles SHA-256 dans `pack-pins.json`, source `unslop-anything` distincte de l’auto-évolution, aucune entrée écrasée. Les écritures proposées dans `.unslop-anything/` (fiche et visites) demandent toujours l’accord de l’utilisateur ; les fichiers de l’auto-évolution ne sont jamais modifiés. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack Superpowers (`packs/superpowers/`, licence MIT, Copyright (c) 2025 Jesse Vincent, commit `522986dabe61efd8bee711a6ffe30df679cf6195`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 15 compétences françaises (méthode, brainstorming, rédaction et exécution de plan, isolation de branche, développement par tâches, TDD, demande et réception de revue, fin de branche, débogage systématique, vérification avant fin, travaux parallèles, rédaction de compétences et diagnostic de la méthode) et 6 commandes `/superpowers-brainstorm`, `/superpowers-plan`, `/superpowers-tdd`, `/superpowers-debug`, `/superpowers-review` et `/superpowers-verifier`. Les greffons multi-plateformes, hooks de session, injection automatique anglaise, télémétrie, logo, compagnon visuel, sous-agents externes, scripts et commandes git automatiques (commit, fusion, poussée, pull request, worktree) sont retirés : Markdown seul, sans script, sans hook et sans synchronisation GitHub. Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, audit d’extension, manifeste et épingles SHA-256 dans `pack-pins.json`, source `superpowers` distincte de l’auto-évolution, aucune entrée écrasée. Les confirmations humaines, le périmètre autorisé et l’auto-évolution restent inchangés. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack Paperclip (`packs/paperclip/`, licence MIT, Copyright (c) 2025 Paperclip AI, commit `82eb03f10ebeee8586d28773d235545fff9051c8`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 10 compétences françaises (méthode, objectifs et alignement, organigramme d’agents, tâches et charge, heartbeats et routines, budget et coûts, revue et approbations, artefacts et mémoire, compétences et évaluations, gouvernance et limites) et 5 commandes `/paperclip-objectif`, `/paperclip-organigramme`, `/paperclip-tache`, `/paperclip-heartbeat` et `/paperclip-revue`. Il adapte les concepts d’organisation d’agents de Paperclip aux fonctions locales déjà présentes dans NEXUS-01 : Chat, Agent, Propositions, Planification, Routines, budget, traces, Évaluations, Instincts, documents, mémoire projet, cerveau Obsidian, confirmations, HITL et audit. Le serveur Node/Express, PostgreSQL/PGlite, Drizzle, Better Auth, l’API cloud, le SSO, le RBAC, les organisations multiples, le mobile, la facturation, les adaptateurs d’agents externes, les heartbeats comme démon caché, les plugins et hooks exécutables, les scripts, le studio serveur et la synchronisation GitHub automatique sont retirés : Markdown seul, sans script ni hook. Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, audit d’extension, manifeste et épingles SHA-256 dans `pack-pins.json`, source `paperclip` distincte de l’auto-évolution, aucune entrée écrasée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack OpenSEO (`packs/open-seo/`, licence MIT, Copyright (c) 2026 Ben Senescu, commit `0c8af8d291f42416aa86535eaf107b08538eaae0`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 10 compétences françaises (méthode, projet SEO, recherche de mots-clés, intentions et pages, audit de page, audit technique, contenu et confiance, visibilité IA, concurrents et lacunes, liens et autorité) et 5 commandes `/openseo-projet`, `/openseo-mots-cles`, `/openseo-audit`, `/openseo-visibilite` et `/openseo-rapport`. Il adapte les méthodes de `every-app/open-seo` aux outils locaux existants : recherche et lecture de pages publiques, navigateur, documents, mémoire projet, cerveau Obsidian, Propositions, confirmations, HITL et audit. Le serveur et l’hébergement Cloudflare/EveryApp, les comptes, la base de données, les paiements, le MCP OpenSEO, l’API DataForSEO et les données payantes, les connecteurs externes, le crawler automatique, les files de travaux, les notifications, les exports serveur, les scripts et la synchronisation GitHub automatique sont retirés : Markdown seul, sans script ni hook. Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, audit d’extension, manifeste et épingles SHA-256 dans `pack-pins.json`, source `open-seo` distincte de l’auto-évolution, aucune entrée écrasée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack Open-LLM-VTuber (`packs/open-llm-vtuber/`, licence MIT, Copyright (c) 2025 Yi-Ting Chiu, commit `992309c0aa19845960228f880013d4685fde93b5`, version source `v1.2.1`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 5 compétences françaises (méthode, compagnon vocal, présence sobre, perception consentie, présence proactive) et 4 commandes `/compagnon`, `/compagnon-voix`, `/compagnon-ecran` et `/compagnon-pauses`. Il relie les concepts de compagnon vocal et visuel aux fonctions locales déjà présentes : voix locale sur clic (whisper.cpp et Windows ou Chatterbox), pièces jointes, OCR, Snow Shot, documents, routines, notifications, mémoire, MCP et confirmations. Live2D et Cubism, modèles et assets d’exemple sous licence séparée, fenêtre transparente cliquable à travers, VAD et micro permanent, streaming et interruption temps réel, fournisseurs cloud et clés, serveur WebSocket et interface web, Docker, adaptateurs HumeAI, Letta et Mem0, mémoire externe automatique, personnages YAML, fonds, sons, live Bilibili, caméra permanente, scripts et boucle autonome sont retirés. Markdown seul, sans script ni asset, synchronisé automatiquement au démarrage avec import manuel toujours disponible, audit `open_llm_vtuber_import`, manifeste et épingles SHA-256 dans `pack-pins.json`, source `open-llm-vtuber` distincte de l’auto-évolution, aucune entrée écrasée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack RAG-Anything (`packs/rag-anything/`, licence MIT, Copyright (c) 2025 Data Intelligence Lab@HKU, commit `585cc6c2fe95fc1ee234e28c656f4251c974bd98`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 6 compétences françaises (méthode, contenu multimodal, index et graphe, requête hybride, requête avec vision, cycle de vie des documents) et 4 commandes `/rag-indexer`, `/rag-question`, `/rag-multimodal` et `/rag-audit`. Il relie les concepts de RAG multimodal — blocs typés texte, image, tableau et équation avec page et légende, chunk et mapping de pages par décalage, entités et relations pondérées, modes de requête local, global, hybride, naïve, mixte et direct, requête avec vision et cycle de vie des documents — aux fonctions locales déjà présentes : dossier autorisé, index documentaire local BM25, conversion MarkItDown optionnelle, OCR Tesseract ou Snow Shot, lecture de fichiers, mémoire projet, cerveau Obsidian, registre de preuves, vérificateur de conclusions et confirmations humaines. Le paquet Python `raganything`, `lightrag-hku`, MinerU, Docling, PaddleOCR, LibreOffice, les bibliothèques audio et vidéo, les fournisseurs de modèles, de vision et d’embeddings, les clés d’API, le stockage et le serveur LightRAG, l’interface web, les files de travaux, les scripts et les exemples sont retirés. Markdown seul, sans script ni asset, synchronisé automatiquement au démarrage avec import manuel toujours disponible, audit `rag_anything_import`, manifeste et épingles SHA-256 dans `pack-pins.json`, source `rag-anything` distincte de l’auto-évolution, aucune entrée écrasée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Le suivi local des **objectifs et des rôles** est disponible dans l’onglet **Agent → Revue**, sans nouvel onglet ni outil agent. Il enregistre les objectifs (titre, description, rôle responsable, indicateur, cible, valeur actuelle, statut, échéance) et les rôles (nom, mission, responsabilités, statut) dans l’artefact chiffré existant `goals-roles.json`, inclus dans les sauvegardes et la migration. Les textes sont masqués par `redactText` avant stockage. La source `goals-roles` est distincte de l’auto-évolution : ce suivi ne lit ni ne modifie `evolution.json`, les compétences ou les commandes. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack ARTEX (`packs/artex/`, licence AGPL-3.0, projet BaaRai, commit `b2431c18ea98e10cb47f14b6d710770a74744ec1`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 10 compétences françaises (méthode, périmètre et autorisation, carte des actifs et preuves, faits et preuves, vérification contradictoire, revue de code défensive, garde-fous et coûts, contenu non fiable, amélioration mesurée, leçons et lacunes) et 5 commandes `/artex-perimetre`, `/artex-preuves`, `/artex-revue`, `/artex-code` et `/artex-lecons`. Il adapte des concepts défensifs de `baarai/artex` aux outils locaux existants : documents, mémoire projet, revue croisée, vérificateur de conclusions, confirmations, HITL, périmètre autorisé, audit et auto-évolution inchangée. Le serveur Go, l’interface Next.js, PostgreSQL, Docker, les workers, scanners, le proxy d’interception, les extensions navigateur, la capture de trafic, les outils Kali/Ghidra/JEPA/Android, les scripts d’exploitation, charges utiles, PoC exécutés, Dreamer, la télémétrie, les notifications, les MCP, plugins, hooks et boucles autonomes sont retirés : Markdown seul, sans script ni outil offensif. Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, audit d’extension, manifeste et épingles SHA-256 dans `pack-pins.json`, source `artex` distincte de l’auto-évolution, aucune entrée écrasée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack Umami (`packs/umami/`, licence MIT, Copyright (c) 2022 Umami Software, Inc., version 3.5.1, commit `71b7be542490e6b7b342e4cf6873af592fbc1833`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 10 compétences françaises (méthode, mesure sans cookies, événements et propriétés, trafic et sources, parcours et sessions, entonnoirs et objectifs, rétention et cohortes, attribution et valeur, Web Vitals et qualité, tableaux de bord et gouvernance) et 5 commandes `/umami-plan`, `/umami-audit`, `/umami-entonnoir`, `/umami-parcours` et `/umami-rapport`. Il adapte les méthodes d’analyse d’audience de `umami-software/umami` à des données fournies ou déclarées, sans collecte : le serveur Next.js, PostgreSQL, ClickHouse, Kafka, Redis, Docker, les routes API, le cloud, les paquets MCP et client API, le tracker JavaScript navigateur, son stockage local de session, le recorder rrweb, les replays et heatmaps de collecte, les clés d’API, le second facteur, les équipes et rôles serveur, les liens courts, les pixels de suivi, le partage public serveur, les imports et exports serveur, les notifications, les e-mails, la télémétrie et les scripts exécutables sont retirés. Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, audit d’extension, manifeste et épingles SHA-256 dans `pack-pins.json`, source `umami` distincte de l’auto-évolution, aucune entrée écrasée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack Mailflare (`packs/mailflare/`, licence AGPL-3.0, projet Mailflare de Cowork.inc, version 0.6.5, commit `6bd59fee315775aa9ff8c59474d6c45e390f45d8`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 14 compétences françaises (méthode, rédaction et envoi préparé, relances et suivi, tri et recherche, promotions et désabonnements, hameçonnage et pièces jointes, anti-spam et réputation, délivrabilité et domaines, calendrier et réservation, fichiers et partage, comptes et secrets, assistant IA et MCP, sauvegardes et import, équipe et gouvernance) et 6 commandes `/mailflare-message`, `/mailflare-tri`, `/mailflare-securite`, `/mailflare-reunion`, `/mailflare-fichiers` et `/mailflare-audit`. Il adapte les méthodes d’organisation et de communication de `coworkinc/mailflare` à des messages, listes et fichiers fournis ou déclarés : l’hébergement Cloudflare Workers, Vercel, Docker et Node, l’interface Next.js, les routes API, JMAP, CalDAV, CardDAV et MCP, les bases D1, PostgreSQL, MySQL, SQLite, Neon, Turso, PGlite et PlanetScale, le stockage R2, B2, S3 et Vercel Blob, les files et tâches planifiées, les fournisseurs SMTP, IMAP, Resend, Amazon SES et Cloudflare Email, la gestion DNS, des domaines et des boîtes, l’envoi réel, les réponses automatiques, les accusés de lecture, les notifications, les comptes, l’authentification, les passkeys, le SSO, les clés API et MCP, le chiffrement serveur, le calendrier, les réservations, les appels vidéo, le Drive, les téléversements et partages, l’assistant IA, les plugins exécutables, les mises à jour automatiques, les migrations, les paiements et la télémétrie sont retirés. Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, audit d’extension, manifeste et épingles SHA-256 dans `pack-pins.json`, source `mailflare` distincte de l’auto-évolution, aucune entrée écrasée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack AutoHedge (`packs/autohedge/`, licence MIT, Copyright (c) 2023 Eternal Reclaimer, version 0.1.5, commit `c549c7950da112286e76725d49f6a25de8fa99bd`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 14 compétences françaises (méthode, thèse de marché, contradiction et renversement, analyse quantitative, sentiment et actualités, risque et dimensionnement, portefeuille et corrélation, exécution et ordre papier, simulation et journal, tenue de marché et inventaire, données et sources, actifs numériques, gouvernance et limites, post-mortem et apprentissage) et 6 commandes `/autohedge-these`, `/autohedge-quant`, `/autohedge-risque`, `/autohedge-ordre`, `/autohedge-journal` et `/autohedge-audit`. Il adapte les méthodes d’analyse de marché, de risque et de simulation de `The-Swarm-Corporation/AutoHedge` à des données et documents fournis : le trading autonome, l’exécution réelle et les outils d’ordre et de portefeuille, la clé privée de portefeuille, Solana, Coinbase et les places d’échange, les API Jupiter, Massive, Polygon, Yahoo et Exa, les agents LLM, OpenAI, Anthropic, les clés API, le CLI, le cadre Swarms, les dépendances Python, le moniteur Bitcoin en temps réel, les prix de repli synthétiques et les journaux d’exemple sont retirés. Markdown seul, sans conseil financier ni garantie de gain. Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, audit d’extension, manifeste et épingles SHA-256 dans `pack-pins.json`, source `autohedge` distincte de l’auto-évolution, aucune entrée écrasée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

Un pack Vibe-Trading (`packs/vibe-trading/`, licence MIT, Copyright (c) 2026 Vibe-Trading Contributors, version 0.1.21, commit `3177e156e4914069669779e0734396a993195b30`) est synchronisé automatiquement au démarrage et reste disponible dans le catalogue avec import manuel de l’onglet **Revue** : 23 compétences françaises (méthode, recherche financière disciplinée, projet de recherche, suivi de thèse, plan de trading, conception de stratégie, validation de backtest, facteurs et alpha, statistiques quantitatives, attribution de performance, risque avancé, options et payoff, paires statistiques, volatilité et régimes, valorisation, analyse fondamentale, macro et événements, optimisation de portefeuille, compte miroir, journal comportemental, données point-in-time, équipe de recherche, mémoire de recherche et auto-évolution) et 8 commandes `/vibe-recherche`, `/vibe-backtest`, `/vibe-facteurs`, `/vibe-risque`, `/vibe-options`, `/vibe-portefeuille`, `/vibe-journal` et `/vibe-evolution`. Il adapte les méthodes de recherche, de test statistique, de valorisation et de journal de `HKUDS/Vibe-Trading` à des données et documents fournis : les 20 connecteurs de courtiers et l’exécution réelle, les comptes et ordres réels, les clés API et identifiants, les fournisseurs de données et de modèles, les agents LLM externes, les serveurs API et MCP, les canaux, planifications et notifications, les interfaces web et bureau, le CLI, les dépendances et scripts Python ou Node, les chargeurs de données, les moteurs exécutables, les journaux d’exemple, les prix de repli synthétiques, la synchronisation GitHub automatique, l’apprentissage autonome et les méthodes graphiques prédictives non robustes (Elliott, harmoniques, Chanlun, Smart Money Concepts, bougies et Ichimoku présentés comme signaux certains) sont retirés. Markdown seul, sans conseil financier ni garantie de gain. Synchronisé automatiquement au démarrage, avec import manuel toujours disponible, audit d’extension, manifeste et épingles SHA-256 dans `pack-pins.json`, source `vibe-trading` distincte de l’auto-évolution, aucune entrée écrasée. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

- **Bibliothèque libre** : onglet Documents et OCR, cartes compactes de free-programming-books
  (licence CC BY 4.0, source et commit dans `packs/bibliotheque/`). Le bouton « Installer
  fiches et index » copie les fiches et les sources anglaises dans
  `Ressources/free-programming-books/` du dossier autorisé, ajoute les notes au cerveau si
  Obsidian est activé, importe la commande `/ressource` et la compétence
  `bibliotheque-ressources`, puis construit l’index documentaire. Les fiches restent
  lisibles même après 60 notes plus récentes. Aucun livre n’est copié.
- **Tous les modèles disponibles** : la page Modèles propose « Ajouter tous les modèles
  disponibles ». NEXUS-01 lit `/models` chez le fournisseur et ajoute jusqu’à 1000 modèles
  actifs absents du magasin, sans écraser l’existant. La synchronisation tourne aussi
  automatiquement au démarrage, après un changement de fournisseur et toutes les 15 minutes :
  chaque nouveau modèle publié par le fournisseur est ajouté seul. Un modèle supprimé
  manuellement n’est pas réajouté par cette synchronisation automatique ; le bouton manuel
  « Ajouter tous les modèles disponibles » ou une recréation manuelle le réintègre. La page Modèles affiche la
  date de la dernière synchronisation automatique et son résultat : modèles ajoutés, aucun
  nouveau modèle, liste vide, clé absente ou fournisseur sans réponse. L’assistant de configuration
  sélectionne tous les modèles détectés, sans limite de 6.
- **Trio de modèles** : la page Modèles propose « Trio de comparaison ». La sélection est
  dynamique : elle lit la liste `/models` du fournisseur (ou reprend les modèles déjà
  configurés quand ils sont déjà trois). Jusqu’à trois candidats actifs sont ajoutés sans
  écraser l’existant, pour donner à l’évolution du noyau de vrais modèles à comparer, même
  avant les premières tâches.
- **Fournisseurs gratuits et allowNoKey** : un catalogue unique (`electron/free-providers.cjs`)
  alimente les presets et les avertissements. Groq vient en premier avec ses 3 modèles gratuits
  et `maxParallel=2` (le 3e modèle sert de juge) ; AxForge est proposé comme fournisseur
  européen (Stockholm, sans journalisation applicative revendiquée, vérification par carte) ;
  Gemini, Cloudflare et NVIDIA servent à la comparaison ou au secours, avec un avertissement de
  confidentialité pour Gemini et une restriction développement/test pour NVIDIA. Pour Groq,
  `maxParallel` est réellement plafonné à 2 (réglages, assistant, connexions et noyau) : avec les
  3 modèles gratuits, deux répondent et le 3e sert de juge. OpenRouter
  n'accepte que les modèles `:free`, pour des évaluations ponctuelles ou un secours. Cohere,
  Z AI, Runcrate, Aion, Gonka, Inpherio, OVHcloud, Kilo, LLM7 et les autres fournisseurs à
  quota faible restent en connexions nommées ou secours ponctuels : leurs modèles sont ajoutés
  inactifs et ne rejoignent jamais le pool actif permanent. La synchronisation `/models` filtre
  chaque fournisseur gratuit connu (allowlist ou motif gratuit) avant tout ajout. Les modèles
  gratuits restent des modèles normaux dans `models`, avec `priceInputPerM=0` et
  `priceOutputPerM=0`, sans `local:true` pour les API distantes. OVHcloud, Kilo et LLM7 peuvent
  fonctionner sans clé uniquement avec le drapeau explicite `allowNoKey` (réglage principal ou
  fournisseur de secours) : aucune fausse clé n'est envoyée et l'en-tête `Authorization` est
  omis.
- **Rotation de clés API par modèle** : la page Modèles ouvre « Clés API » sur chaque modèle
  pour ajouter jusqu'à 5 000 clés au même `api_model` (une par ligne), importer la clé
  principale, passer à la clé suivante, réinitialiser ou supprimer. Les clés sont chiffrées dans
  l'artefact `model-key-pools.json` (AES-256-GCM), jamais renvoyées en clair par l'IPC et jamais
  journalisées. Tant qu'un pool est non vide, il est la source unique des clés pour ce modèle,
  y compris en secours. La clé active reste utilisée jusqu'à épuisement : un 429 ou un 402
  (crédit épuisé) la marque épuisée (respectivement 24 h et 30 jours de repos) et la requête
  passe automatiquement à la clé disponible suivante ; un 401/403 la marque invalide. Une requête
  peut essayer jusqu'à 32 clés différentes. Un appel réussi ne réécrit pas le fichier du pool :
  la dernière utilisation reste en mémoire et n'est enregistrée qu'à la prochaine écriture réelle
  (échec, ajout, suppression ou réinitialisation). Le pool est inclus dans la sauvegarde complète
  et supprimé par « Effacer toutes mes données ».

L'agent exécute une boucle ReAct : il choisit un outil, lit le résultat, puis poursuit jusqu'à
la réponse finale. Une tâche peut être mise en pause, reprise ou arrêtée. Le nombre d'étapes,
le budget de contexte et les budgets d'appels sont bornés par les réglages.

- **62 outils classés** par `electron/capabilities.cjs` : fichiers du dossier autorisé (lister,
  lire, écrire, copier, déplacer, supprimer, renommer en lot, organiser, empreintes, doublons,
  espace disque), web (recherche, lecture de page, recherche puis lecture, recherche
  approfondie), navigateur (ouvrir, texte, liens, capture, formulaire, clic), documents (index
  et recherche PDF, DOCX, XLSX), OCR d'images avec Tesseract, coffre (identifiants, TOTP),
  shell, évolution, propositions, CAO 3D Sculta (évaluation stricte, lint, points de reprise
  et export), impression 3D sculta-print (profils, audit DFM, orientation, export) et serveurs
  MCP externes (liste des outils, appel avec confirmation). Le générateur de mots de passe
  reste dans le bouton du coffre, hors de la liste de l'agent.
- **Confirmations** : les actions sensibles ou dangereuses demandent votre accord dans une
  boîte de confirmation. Les décisions et les appels d'outils sont inscrits dans le journal
  d'audit.
- **Mode autonome** : l'agent enchaîne plusieurs cycles sur un objectif, avec une limite de
  cycles par jour. Les outils dangereux restent soumis à confirmation, sauf si vous l'autorisez
  explicitement dans les réglages.
- **Planification** : tâches programmées une fois, chaque jour, chaque semaine ou à intervalle
  régulier.
- **Mémoire projet** : notes et consignes du projet ajoutées au contexte de l'agent.
- **Mémoire apprenante locale** : inspirée des concepts publics de Hindsight (MIT), elle garde dans une banque chiffrée les faits validés et les expériences (tâches, échanges, agent, auto-évolution), consolide des observations avec leurs preuves, entretient des modèles mentaux et une réflexion locale, masque les secrets avant stockage et enrichit le contexte des réponses. Aucun serveur, appel réseau ou outil agent supplémentaire ; l’auto-évolution reste inchangée.
- **Coffre** : stockage local chiffré (AES-256-GCM, clé dérivée par scrypt), verrouillé après
  5 échecs.
- **Propositions** : l'agent prépare une note, une écriture de fichier ou une commande shell.
  Rien n'est exécuté avant votre approbation.
- **Traces, audit et métriques** : historique des exécutions, journal d'audit et suivi des
  anomalies.
- **Sauvegardes** : copie complète des données, du coffre et du cerveau, avec test de
  restauration et empreintes SHA-256.
- **Auto-évolution autonome** : activée par défaut pour les nouvelles installations, elle
  applique à chaque cycle les notes, compétences, commandes et réglages automatiquement, sans
  validation préalable. Elle a accès à tous les réglages et peut modifier les règles HITL, le
  contrat de périmètre, la signature HMAC, les réglages de sécurité, les identifiants,
  fournisseurs et prix. Les cycles par jour, la déduplication sur 7 jours, le hash d’intégrité,
  l’audit et l’annulation sont conservés. Une compétence ne contient aucun script exécutable.
- **Compétences et commandes** : compétences versionnées en lecture/import `SKILL.md`,
  françaises ou anglaises, sans script actif ni `allowed-tools` ; commandes utilisateur `/nom`
  avec `$ARGUMENTS` ou `{{prompt}}`, versions et restauration. Les noms peuvent venir du
  frontmatter, du titre Markdown ou du nom de fichier. Sans plafond de nombre : 200 000
  caractères par compétence, 100 000 par commande, 4 000 par description ; import de fichier
  jusqu’à 1 Mo (compétence) ou 500 Ko (commande). L’agent reçoit les commandes actives comme procédures automatiques : il les
  applique seul quand la demande correspond, sans que vous tapiez `/nom`. Vous pouvez encore
  taper `/nom` pour forcer une commande. Un onglet **Compétences et options** permet de les
  gérer, avec l’état de confiance `AGENTS.md`, les snapshots, les connexions nommées et les
  hooks. Dans le **Chat**, le sélecteur « Compétence » permet de choisir manuellement une
  compétence active pour le message (ou « Aucune ») ; sa méthode est ajoutée au prompt
  système et rappelée par un badge. Une compétence archivée est refusée. Un sélecteur « Modèle » dans la zone d’envoi permet de choisir le modèle utilisé pour chaque message parmi les modèles actifs et inactifs ; un modèle inactif choisi n’est pas activé dans la page Modèles. « Automatique (sélection par défaut) » garde le fonctionnement habituel sur les seuls modèles actifs (pool actif, `maxParallel`, juge et comparaison 3D). Le modèle choisi est inscrit par un badge sur le message. Quand l’agent
  applique automatiquement une commande, un petit indicateur affiche son nom dans
  l’activité en direct, le résultat et l’historique des exécutions.
- **Mesure et retrait** : chaque évolution appliquée est mesurée après au moins 4 exécutions à
  partir des commandes utilisateur et du flux JSONL. Si la réussite baisse de plus de 25 points
  ou si le coût monte anormalement (plus de ×1,5 avec au moins 0,001 $ de plus), une alerte de
  mesure dégradée s’affiche. Aucun retrait n’est appliqué automatiquement : le retrait manuel
  reste possible avec confirmation et il est réversible. Le parcours Electron réel vérifie ce
  cas avec un second scan après 4 échecs, une alerte `role="alert"` et un toast, l’absence de
  retrait automatique, puis le retrait manuel de toutes les évolutions et l’audit.
- **Snapshots chiffrés** : avant la première action mutante d’une exécution, le dossier autorisé
  est capturé (jusqu’à 250 fichiers et 8 Mo). L’aperçu et la restauration remettent les fichiers
  dans leur état antérieur ; le journal d’audit reste immuable.
- **Instructions `AGENTS.md`** : lues seulement après confiance explicite sur le dossier autorisé,
  avec masquage des secrets et sans autorité sur les règles de sécurité.
- **Export JSONL** : export déchiffré des traces (`schema: nexus-run-event-v1`).
- **Contexte piloté et suggestions** : `context_manage` (désactivé par défaut) épingle, retire ou
  compacte uniquement le contexte de travail, avec archives chiffrées. Les suggestions de
  question suivante sont un appel séparé sans outil, mis en cache, au coût affiché à part, et
  désactivées par défaut.
- **Connexions nommées** : profils chiffrés choisissant fournisseur, modèle, étapes et température,
  sans stocker d’identifiant. La clé reste dans les réglages principaux.
- **Hooks utilisateur opt-in** : programmes locaux configurés par vous uniquement, créés
  inactifs puis activés explicitement, lancés sans shell sur `run_start`, `turn_after` (après
  chaque tour), `tool_before`, `tool_after` et `run_finish`. Chemin absolu obligatoire, entrée
  sans secret, sortie masquée, délai maximal de 10 000 ms et journal d’audit `hook_result`
  sans secret. Seul un échec de `tool_before` bloque l’outil. Les hooks ne sont jamais lus dans
  un projet et ne sont modifiables ni par l’agent ni par l’auto-évolution.

## CAO 3D avec Sculta

NEXUS-01 peut utiliser [Sculta](https://github.com/wrong-nebula/sculta), un moteur de
modélisation 3D en ligne de commande. Le binaire n'est pas fourni : l’assistant de premier démarrage
peut installer la CLI Sculta en un clic ; sinon installez-la séparément et définissez `NEXUS_SCULTA_BIN` si la commande `sculta` n'est pas dans le PATH.
Aucun port réseau n'est ouvert et aucun code Sculta n'est intégré à l'application. Sculta est
un logiciel séparé, publié sous licence GPL-3.0-or-later.

Dans **Paramètres → CAO 3D avec Sculta**, activez les outils de l'agent, choisissez l'unité
par défaut (`mm` par défaut), puis activez en option le module d'impression 3D `sculta-print`
(désactivé par défaut, réglage `scultaPrintEnabled`). Choisissez l'imprimante et la matière 3D
(`scultaPrinter`, `scultaMaterial`) ou chargez les profils disponibles avec « Charger les profils
d'impression » (volume, buses, emplacements multi-matériaux, matières, inserts thermiques).
Le bouton « Tester le moteur » vérifie la CLI. Les exports et les imports restent dans le dossier
autorisé ; chaque export demande votre confirmation et les auteurs utiles sont inscrits dans
l'audit. NEXUS-01 n'intègre pas le moteur Sculta en WASM : seule la CLI externe est utilisée.

L'agent dispose de 4 outils Sculta :

- `sculta_eval` : évalue un script Sculta-Pipe en mode strict et renvoie les invariants des
  pièces (étanchéité, arêtes non-manifold, volume, dimensions).
- `sculta_inspect` : lit la spécification Sculta-Pipe (sujet `deform`, `curves`, `uv`,
  `normals`, `remesh` ou `scene`) ou lance le lint et le graphe de contacts.
- `sculta_export` : écrit un fichier `.glb`, `.step`, `.stl`, `.3mf`, `.obj`, `.svg` ou `.png`
  dans le dossier autorisé, après confirmation.
- `sculta_tx` : gère les points de reprise du script courant (`checkpoint`, `rollback`, `undo`,
  `reset`).

**Atelier 3D** (onglet Agent) : éditeur de script, exécution stricte, aperçu PNG 4 vues, plan
SVG coté, liste des pièces et invariants, points de reprise, export dans le dossier autorisé et
enregistrement dans le cerveau Obsidian. Les créations 3D récentes s'affichent aussi dans le
**Chat** et le **Journal** (filtre « 3D »). Les exports et notes sont stockés dans la
bibliothèque CAO chiffrée (`sculta-library.json`) et, si le cerveau Obsidian est activé, dans
`03_Modeles` (script `.sculta`, note Markdown, aperçu PNG et plan SVG en clair).

**Visualiseur 3D local (three.js)** : l'Atelier 3D, le Chat et le Journal ouvrent un
visualiseur 3D local, chargé à la demande. three.js 0.187.0 est intégré au build, sans CDN
ni accès réseau (`connect-src 'none'`). Il lit les fichiers locaux `.glb`, `.stl`, `.obj` et
`.3mf` (16 Mo maximum) et le GLB temporaire borné ajouté à la réponse de `sculta:studio-run`
(8 Mo maximum, en-tête glTF 2 vérifié, SHA-256, fichier temporaire supprimé après lecture,
option `includeModel` pour le désactiver). Le visualiseur offre rotation et zoom avec
OrbitControls et boutons clavier accessibles, cube d'orientation et vues orthographiques,
sélection par clic ou par la liste des pièces, mesures déjà calculées par Sculta, arêtes,
coupe visuelle désactivée par défaut, moteur WebGL 2,
décodeurs Draco, KTX2 et Meshopt embarqués localement, et lecture des animations GLB en pause.
Le transcodeur KTX2 Basis est patché pour fonctionner sous la CSP stricte, sans `'unsafe-eval'`.
Les images GLB embarquées sont converties en data URL locale, sans `blob:` d’image ni réseau.
Les étiquettes et cartes de pièces restent en HTML accessible. Sculta reste la source de
vérité : le visualiseur ne calcule ni volume ni étanchéité. Sans WebGL 2, un repli affiche les
aperçus PNG et plans SVG existants. La **carte 3D de l'évolution** lit une copie de
`api.stats.get()` en lecture seule (ligne de fitness, colonnes de mutations, modèles en relief)
sans modifier le graphique SVG, le JSON du génome, les calculs, les mutations ni les
propositions. Aucun nouvel outil agent, aucun nouvel onglet, aucun nouveau réglage : toujours
62 outils et 12 onglets.

**Juge géométrique** : quand Sculta est activé et qu'au moins deux réponses de modèles
contiennent un script Sculta-Pipe, la comparaison multi-modèles remplace le juge LLM par une
note géométrique déterministe (étanchéité, arêtes non-manifold, maillage propre, avertissements).
La source affichée est « Mesuré par la géométrie Sculta ».

**Mode de comparaison 3D** : dans **Console** ou **Chat**, activez « Comparaison 3D Sculta ».
Sculta sélectionne au plus `maxParallel` modèles actifs, avec au moins 2 modèles si disponibles,
et leur envoie la consigne de produire uniquement un script Sculta-Pipe complet dans un bloc
balisé `sculta`. Sculta mesure ensuite chaque réponse : étanchéité,
dimensions (L × l × H), volume et défauts (maillage ouvert, arêtes non-manifold, faces
dégénérées, sommets invalides, avertissements). La meilleure mesure est retenue. Si la demande
contient des dimensions cibles (`20 × 30 × 40 mm` ou `cube de 20 mm`), l'écart aux dimensions
est aussi pénalisé. Chaque carte de modèle affiche ses mesures ; une réponse sans script ou
non évaluable reste classée avec ses défauts.

**Impression 3D en option** (CLI externe `sculta-print`, ou `NEXUS_SCULTA_PRINT_BIN`) : quand le
module est activé dans les réglages, l'agent obtient 4 outils supplémentaires :
`sculta_print_profiles` (imprimantes, buses, emplacements multi-matériaux, matières et inserts
thermiques), `sculta_print_check` (audit DFM : surplombs, parois, volume imprimable, carte
thermique PNG optionnelle, changements de matière AMS/MMU et purge estimée),
`sculta_print_orient` (orientation automatique) et `sculta_print_export` (3MF, STEP, STL, OBJ ou
GLB prêt pour trancheur, avec confirmation). L'export `.3mf` est multi-couleur à partir des
appels `mat("nom", color=(r,g,b))` du script ; il écrit les groupes de couleurs et la
configuration des trancheurs (Bambu Studio, OrcaSlicer, PrusaSlicer). Les options
`modifiers` (`--modifier <pièce>`) marquent des pièces modificateurs et `noThumbnail`
(`--no-thumbnail`) omet la vignette de plateau. Le résultat renvoie les couleurs, le nombre
d'emplacements, les pièces, les dimensions et le rapport du CLI. L'**Atelier 3D** propose aussi
un bloc Impression 3D : contrôle d'imprimabilité, orientation automatique et export `.3mf`
multi-couleur avec choix de l'imprimante, de la matière et des pièces modificateurs. Si le
module est désactivé, les outils d'impression sont refusés. Sculta Print reste un logiciel
séparé, non fourni avec NEXUS-01 et publié sous licence GPL-3.0-or-later.

**Serveurs MCP externes** : dans **Paramètres → Serveurs MCP externes**, saisissez une liste JSON
de 5 serveurs maximum (`name`, `command`, `args`, `enabled`, et `allowedTools` optionnel : jusqu’à
80 motifs `*` final). L'agent obtient 2 outils : `mcp_list_tools` et `mcp_call_tool` (confirmation
obligatoire, journal d'audit), sans nouvel outil : toujours 62 outils. Chaque serveur garde une
session persistante (initialisation unique, plusieurs appels, délai par appel étendu pour la
capture longue, les exports et l’enregistrement, arrêt propre, redémarrage paresseux après
crash), sans shell ; les fichiers `.cmd` et `.bat` sont refusés.
Un serveur MCP Sculta (`sculta-mcp`) ou `sculta-print --mcp` peut être configuré ainsi.

**Snow Shot (externe)** : le bouton « Insérer le modèle Snow Shot » ajoute une entrée
d’exemple prête à adapter (`snow-shot`, chemin `snow-shot-mcp.exe`, `args: ["--launch-app"]` ou `[]`)
à la configuration MCP existante, sans remplacer les autres serveurs et sans créer de doublon.
Snow Shot reste un logiciel séparé : aucun code Snow Shot n’est intégré ni copié. L’assistant de premier démarrage peut l’installer via winget.

- Liste blanche : par défaut, seuls statut, captures, documents/jobs/artefacts, annotations,
  épinglage et OCR local sont autorisés. Les outils sensibles (réglages, identifiants, mises à
  jour, import/export de configuration, historique, nettoyage du stockage, traduction en ligne,
  IA en ligne, `app_action`) sont toujours bloqués, même avec `allowedTools: ["*"]`.
- Chemins forcés dans `<dossier autorisé>` ; `automatic_path: true` est refusé.
- Images PNG et artefacts MCP enregistrés localement dans `<dossier autorisé>/Captures/`
  (16 Mo maximum, SHA-256, nom contrôlé) ; les morceaux base64 des artefacts sont réassemblés.
  Aucune image brute n’est envoyée au fournisseur.
- Enregistrement d’écran désactivé par défaut ; activable seulement par `allowedTools` explicite
  (par exemple `snow_shot_recording_*`), avec confirmation obligatoire.
- L’onglet **Documents et OCR** propose « Capturer avec Snow Shot » (écran principal ou fenêtre
  active) puis l’OCR Tesseract par défaut, et « OCR avec Snow Shot » comme choix manuel local
  seulement. Tesseract reste le moteur par défaut.
- Pack statique `packs/snow-shot/` : compétence `capture-ecran` et commande `/capture-ecran`,
  sans script exécutable, à importer depuis Compétences et Commandes.
- Test réel réutilisable : `npm run test:integration:snow-shot` détecte `snow-shot-mcp.exe`
  (PATH, dossiers d’installation courants ou `NEXUS_SNOW_SHOT_BIN`), vérifie la liste des outils,
  la session persistante, la capture directe dans `<dossier autorisé>/Captures` et les refus des
  outils sensibles et des chemins hors dossier. Sans binaire, il est ignoré avec un message clair,
  sans faux serveur MCP.
- La configuration MCP et la liste blanche passent par la validation de structure ; l’auto-évolution peut modifier `mcpServers`.

**Hex (externe, lecture seule)** : l’assistant de premier démarrage peut installer Hex via son script officiel, mais NEXUS-01 ne le met pas à jour
et ne télécharge aucun modèle. Le bouton « Insérer le modèle Hex » ajoute une entrée d’exemple
(`name: "hex"`, `command: "hex"`, `args: ["mcp"]`) à la configuration MCP existante dans
**Serveurs MCP externes**, sans remplacer les autres serveurs et sans créer de doublon.

- Détection locale en lecture seule (`hex --version`, `hex status --json`) : « Hex absent »,
  « Hex installé, application arrêtée », « Modèle Hex manquant » ou « Hex prêt ». Bouton
  **Rafraîchir le statut Hex** et diagnostic copiable dans **Documents et OCR → Hex**. Le statut
  est aussi actualisé au retour du focus dans NEXUS-01 ; les messages indiquent la correction
  (installer Hex depuis l’assistant de premier démarrage, ajouter `hex` au PATH ou définir `NEXUS_HEX`, ouvrir Hex avec un
  modèle local).
- MCP Hex : liste blanche stricte `list_meetings`, `search_transcripts`, `get_transcript`,
  `get_meeting_notes` et `get_chapters`, même avec `allowedTools: ["*"]`. Tout autre outil est
  refusé. `mcpServers` est accessible à l’auto-évolution et il n’y a aucun nouvel outil agent
  (toujours 62 outils).
- Import humain des réunions vers `<dossier autorisé>/Hex/Reunions/`, dédoublonné par identifiant,
  avec notes, chapitres, locuteurs, tags et transcription. Export SRT/VTT sur clic humain vers
  `Hex/Sous-titres/`. Taille et sortie bornées, index documentaire et note Obsidian si activés,
  audit. Aucune synchronisation automatique ; aucune suppression de réunion.
- Transcription locale audio et vidéo avec `hex transcribe` depuis **Documents et OCR → Hex** :
  chemin vérifié dans le dossier autorisé, tableau d’arguments sans shell, 200 Mo et 10 minutes
  maximum, sortie bornée. Tesseract reste le moteur des images. Un modèle Hex déjà installé est
  obligatoire ; un modèle absent ou un fichier sans parole donne un message clair, sans blocage.
- Dictée : bouton **Dictée Hex** dans le chat et la saisie de l’agent, avec consentement
  microphone obligatoire. Le bouton vérifie le statut Hex avant le consentement : il est grisé
  avec un message d’aide si Hex est absent, arrêté ou sans modèle local, puis se réactive au
  retour dans NEXUS-01 (ou avec **Rafraîchir le statut Hex** dans Documents et OCR). Seules les
  commandes CLI `dictation start` et `dictation stop --print` sont utilisées (`stop --print` sur
  Windows). Aucun déclenchement autonome et aucun jeton de `local-api.json` n’est lu ni journalisé.
  Le texte dicté s’insère dans la saisie ou une note.
- Enregistrement de réunion Hex : aucun contrôle start/stop dans NEXUS-01. Seul le statut Hex est
  affiché en lecture seule.
- Vocabulaire `.hexwords` : glossaire NEXUS (`hexGlossary`, 8000 caractères maximum) exporté sur
  clic humain vers `Hex/vocabulaire.hexwords` au format `hex.words` v1, avec `madeBy` NEXUS-01.
  Relire avant import dans Hex. L’export reste manuel ; l’auto-évolution peut modifier le glossaire.
- Historique de dictée : aperçu filtré par date et application (`hex history --json`), puis import
  humain des dictées sélectionnées vers `Hex/Historique/` et le cerveau si activé. Aucune
  surveillance continue. Rétention Hex de 7 jours par défaut.
- Captures Annotate `.hexannotation` : import humain uniquement ; lecture bornée de `summary.md`,
  `annotation.json` (64 Mo maximum) et des images, OCR Tesseract NEXUS réutilisé, rapport écrit
  dans `Hex/Annotations/`. Optionnel, Snow Shot restant le moyen par défaut pour les captures.
- Pack statique `packs/hex/` : compétence `reunion-hex` et commandes `/reunion-hex` et
  `/chercher-hex`, Markdown seulement, sans script ni `allowed-tools`, import manuel via
  Compétences et Commandes. Les commandes citent l’identifiant et la plage horaire.
- Test réel réutilisable : `npm run test:integration:hex` détecte la commande `hex` (`NEXUS_HEX`
  ou PATH). S’il la trouve, il vérifie le statut en lecture seule, la liste réelle des réunions
  (`hex meetings list --json`), un export SRT réel vers `<dossier autorisé>/Hex/Sous-titres/`
  et le refus des outils MCP hors liste blanche, même avec `allowedTools: ["*"]`. Sans `hex`,
  il est ignoré avec un message clair, sans faux binaire et sans installer Hex. Sans réunion
  disponible, seul le test d’export SRT est ignoré avec un message clair.

**MarkItDown (externe, stdio)** : le bouton « Insérer le modèle MarkItDown » ajoute
une entrée d’exemple (`name: "markitdown"`, `command: "markitdown-mcp"`, `args: []`,
`allowedTools: ["convert_to_markdown"]`) à la configuration MCP existante, sans remplacer les
autres serveurs et sans créer de doublon. L’assistant de premier démarrage peut installer la CLI MarkItDown et Python si besoin, mais pas le serveur MCP `markitdown-mcp` ; il
n’active rien par défaut. Prérequis pour ce serveur MCP : Python 3.10 à 3.14 et `pip install markitdown-mcp` ;
utilisez la commande `markitdown-mcp` ou le chemin complet de `markitdown-mcp.exe`. Mode stdio
uniquement : n’ajoutez pas `--http` ni `--sse`. MarkItDown reste un serveur local séparé,
licence MIT, Copyright Microsoft Corporation.

- Liste blanche stricte : `convert_to_markdown` seulement, même avec `allowedTools: ["*"]`.
  La règle s’applique à tout serveur nommé `markitdown` ou `markitdown-mcp` ou dont la commande
  est `markitdown-mcp(.exe)`.
- Fichiers : l’argument `uri` doit désigner un fichier local du `<dossier autorisé>`, sous forme
  d’URI `file:///...` ou de chemin local. L’URI est normalisée avant l’envoi. Les URI `http:`,
  `https:`, `data:`, les hôtes distants, les dossiers, les chemins `..` et les liens qui sortent
  du dossier sont refusés. Le dossier autorisé doit être choisi dans l’onglet Agent.
- Adaptateur local optionnel pour `fs_convert` et l’index documentaire : NEXUS-01 essaie dans
  cet ordre `NEXUS_MARKITDOWN_BIN` (chemin de `markitdown.exe` ou d’un script), l’adaptateur
  Python si `NEXUS_MARKITDOWN_PYTHON` ou `NEXUS_MARKITDOWN_ENGINE` est défini, la CLI du venv géré par l’assistant
  (`%USERPROFILE%\NEXUS-01-markitdown\.venv\Scripts\markitdown.exe`), puis la commande `markitdown` du PATH. **Application empaquetée** : le dossier `tools/` n’est pas embarqué.
  Utilisez la CLI `markitdown` du PATH (ou `NEXUS_MARKITDOWN_BIN`), ou copiez
  `markitdown_engine.py` hors de l’application et pointez `NEXUS_MARKITDOWN_ENGINE` vers ce
  fichier, avec `NEXUS_MARKITDOWN_PYTHON` vers le `python.exe` du venv. Depuis le dépôt source,
  `NEXUS_MARKITDOWN_PYTHON` suffit : `tools/markitdown-engine/markitdown_engine.py` est utilisé
  automatiquement. Commandes d’installation et variables pour l’application installée : voir
  `tools/markitdown-engine/README.md`. Formats ajoutés : PPTX, XLS, MSG, EPUB, ZIP et images
  (métadonnées) ; PDF, DOCX, XLSX, HTML, CSV, JSON et XML profitent d’une conversion Markdown
  plus structurée quand le moteur est présent. Appel sans shell, fichier vérifié dans le
  dossier autorisé, 50 Mo maximum, délai borné (30 s par défaut, 120 s maximum), sortie bornée,
  plugins désactivés. Si Python ou MarkItDown manque ou échoue sur un format déjà pris en
  charge, l’extracteur intégré reste utilisé. Installation opt-in et extras locaux seulement :
  voir `tools/markitdown-engine/README.md`.
- Volontairement non activés : plugins tiers, `markitdown-ocr`, Azure Document Intelligence,
  Azure Content Understanding, transcription audio, YouTube et Docker. Aucun client LLM, aucune
  URI réseau et aucun extra cloud ne sont utilisés par l’adaptateur.
- Toujours 62 outils et 12 onglets ; `mcpServers` reste accessible à l’auto-évolution.
- Vérifications : `npx vitest run test/markitdown-mcp.test.ts test/markitdown-engine.test.ts`. Tests réels optionnels : `NEXUS_MARKITDOWN_PYTHON=<python du venv> npx vitest run test/markitdown-real.test.ts` (ignorés si MarkItDown n’est pas installé).

## Prérequis

- Windows 10 ou 11, 64 bits.
- Node.js 22 ou plus récent pour compiler.
- Une clé API d'un service compatible OpenAI (OpenAI, OpenRouter, Groq, Mistral, Ollama local…).

## Démarrage rapide

```bash
npm install
npm run dev:app     # ouvre la fenêtre Electron avec le rechargement à chaud
```

Au premier lancement, un assistant demande l'adresse du service, la clé, puis les modèles à
utiliser. Les boutons « Tester » et « Ajouter » permettent de vérifier la connexion.

## Lecture vocale Chatterbox

Chatterbox reste optionnel et local. Python 3.11 est recommandé.

```bash
py -3.11 -m venv tools/chatterbox-venv
tools/chatterbox-venv/Scripts/pip install chatterbox-tts
tools/chatterbox-venv/Scripts/python tools/chatterbox-bridge.py --port 8180 --device auto
```

Le premier appel télécharge le modèle (environ 3 Go) et peut prendre plusieurs minutes.
Le pont écoute uniquement sur `127.0.0.1`.

Dans NEXUS-01, ouvrez **Paramètres → Freefall : risque et voix locale**, cochez
« Lecture vocale (sur clic « Lire ») », choisissez « Chatterbox local (127.0.0.1, optionnel) »
et gardez l’adresse `http://127.0.0.1:8180` avec le modèle `Multilingual` pour le français.
Cliquez sur « Tester le pont Chatterbox », puis sur « Lire » dans un message de l’agent.
Laissez « Repli automatique sur la synthèse Windows si Chatterbox échoue » coché pour garder
la voix Windows en secours. Pour une voix clonée, lancez le pont avec
`--allowed-root "dossier autorisé"` et confirmez le consentement dans les réglages.

## Fabriquer l'application Windows

```bash
npm run dist:win
```

Résultat dans `release/` :

- `NEXUS-01-Setup-1.1.0.exe` : installateur (choix du dossier, raccourcis Bureau et menu Démarrer).
- `NEXUS-01-Portable-1.1.0.exe` : version portable, sans installation.
- `win-unpacked/NEXUS-01.exe` : exécutable direct.

L'installateur produit n'est pas signé : Windows peut afficher un avertissement SmartScreen. Pour
le signer, fournissez un certificat de signature de code via `CSC_LINK` et `CSC_KEY_PASSWORD`
avant `npm run dist:win`.

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur Vite seul (navigation impossible : l'interface a besoin d'Electron) |
| `npm run dev:app` | Vite + fenêtre Electron |
| `npm run build` | Vérification TypeScript puis build de l'interface |
| `npm start` | Lance l'application déjà compilée |
| `npm run smoke` | Test de démarrage sans fenêtre visible |
| `npm run verify:wipe` | Crée des données par les opérations réelles, vérifie l'effacement et l'assistant, puis restaure la copie locale |
| `npm run verify:chat-ui` | Ouvre le chat dans Electron avec un faux fournisseur, arrête pendant le classement et vérifie l'affichage |
| `npm run verify:chat-model-ui` | Ouvre le chat dans Electron avec deux modèles actifs et un inactif : vérifie le mode automatique (modèles actifs seuls), le choix du modèle inactif pour un message, son badge et l’absence d’activation |
| `npm run verify:agent-ui` | Ouvre la page Agent dans Electron et vérifie les 12 onglets (dont Instincts, Évaluations et Revue), l'installation de la bibliothèque libre, les 21 scénarios d'évaluation, la synchronisation automatique et l'import manuel des packs Enquête, AAS, Design DNA (6) et Stickman (7, 4 compétences et 3 commandes, /video-stickman) avec leurs épingles SHA-256, l'import réel de `ui-ux-pro-max`, de la commande `/design-plan` et de quatre fiches de données (`donnees-styles`, `donnees-palettes`, `donnees-typographie`, `donnees-ux`) par « Importer la sélection (4) » (source, contenus, 6 épingles SHA-256, audit `uiux_import`, expansion de `/design-plan` sans modèle réel, recherche BM25 réelle via `skill_read` avec `query` : résultat attendu en tête, limite de lignes, cas sans résultat, corps intact, 62 outils, auto-évolution intacte) et le contrôle du catalogue Pack UI UX Pro Max (18, 16 compétences et 2 commandes), le catalogue Pack API publiques (7, 5 compétences et 2 commandes) avec import réel des 7 éléments (source, contenus, 7 épingles SHA-256, audit `public_apis_import`, expansion de `/api-publique` et `/verifier-api`, recherche BM25 via `skill_read` avec `query`, 62 outils, 12 onglets, 21 scénarios, auto-évolution intacte), la confirmation, les réglages, le scan et l'alerte de mesure dégradée de l'auto-évolution (second scan après 4 échecs, `role="alert"`, toast, aucun retrait automatique), le retrait manuel de toutes les évolutions et l'audit, le bouton « Ajouter « Fidélité visuelle » » (sans ajout), l'ajout manuel idempotent du scénario « Stickman - Portes d'approbation » (21 scénarios par défaut intacts) et le panneau des passeports Design DNA (sans enregistrement) |
| `npm run verify:pages-ui` | Ouvre Setup, Console, Modèles, Paramètres, Chat, Évolution et Journal dans Electron : synchronisation complète des modèles (ajout, doublon, nettoyage), trio de modèles, panneau MCP avec insertion du modèle MarkItDown (62 outils et 12 onglets Agent inchangés), carte 3D de l'évolution (repli WebGL), sauvegardes, restauration et audit |
| `npm run verify:sculta-ui` | Ouvre Paramètres, Agent, Chat et Journal dans Electron avec de fausses CLI Sculta et sculta-print et un faux serveur MCP : panneau, Atelier 3D, visualiseur 3D local (repli PNG/SVG, WebGL 2), GLB temporaire borné (valide, optionnel, invalide ou trop gros rejeté, supprimé), GLB réel Draco + KTX2 Basis et GLB animé (AnimationMixer), clic souris Raycaster et glissement OrbitControls dans le canevas, bibliothèque, impression et outils |
| `npm run verify:viewer-webgl` | Ouvre le Journal dans Electron, ouvre le visualiseur 3D local, charge un petit GLB triangulaire local, vérifie que le moteur affiché est WebGLRenderer WebGL 2 sans repli ni alerte, que le contexte WebGL 2 est actif, que la capture du canevas dépasse les seuils de 0,2 % de pixels clairs et 0,1 % de pixels colorés et qu’aucune erreur console ou de page ne survient |
| `npm run verify:affine-ui` | Ouvre Revue, la palette Ctrl+K et Documents et OCR dans Electron : catalogue Pack AFFiNE (7 éléments, 5 compétences et 2 commandes), import réel de `/affine-plan` et de la compétence wiki, palette (focus, recherche « affine » groupée, navigation clavier vers Compétences et options et Documents et OCR, document indexé `rapport-lunaire.md` trouvé), éditeur de blocs local (saisie, ajout d’un bloc Encadré, enregistrement scellé, rechargement, import Markdown en 4 blocs, exports Markdown/HTML, impression PDF, suppression) |
| `npm run test` | Tests unitaires, puis le scénario complet |
| `npm run test:unit` | Tests unitaires seuls |
| `npm run test:coverage` | Tests unitaires avec couverture de `electron/` et `src/` (rapport texte et HTML dans `coverage/`, seuils dans `vitest.config.ts`) |
| `npm run test:a11y` | Audit d'accessibilité automatisé de l'interface |
| `npm run verify:architecture` | Contrôle de taille des fichiers, frontières renderer/preload et présence des modules et documents |
| `npm run test:integration:hex` | Test réel optionnel avec la commande `hex` : statut en lecture seule, liste des réunions, export SRT vers `<dossier autorisé>/Hex/Sous-titres/` et refus des outils MCP hors liste blanche, même avec `allowedTools: ["*"]`. Ignoré avec un message clair si `hex` et `NEXUS_HEX` sont absents ; rien n’est installé |
| `npm run test:integration:sculta-print` | Test d’intégration optionnel avec un vrai binaire `sculta-print` : profils, 3MF multi-couleur et pièces modificateurs. Ignoré avec un message si `NEXUS_SCULTA_PRINT_BIN` et `sculta-print` sont absents |
| `npm run test:integration:snow-shot` | Test réel optionnel avec un vrai `snow-shot-mcp.exe` : liste des outils, session persistante, capture directe dans le dossier autorisé, refus des outils sensibles et des chemins hors dossier. Ignoré avec un message clair si le binaire est absent ; aucun faux serveur |
| `npm run verify:local` | Vérifie le noyau de bout en bout avec un faux fournisseur local |
| `npm run verify:live` | Teste un vrai fournisseur : liste, flux, juge, mémoire, arrêt |
| `npm run check` | Lint, types, architecture et tests locaux, sans Electron |
| `npm run lint` | ESLint sur `src`, `electron`, `test` |
| `npm run icon` | Régénère `build/icon.png` et `build/icon.ico` depuis `public/favicon.svg` |

Avec `NEXUS_VERIFY_WEBGL=1`, `verify:sculta-ui` et `verify:pages-ui` activent WebGL 2 pour
vérifier le moteur three.js réel, les interactions, le clic souris Raycaster et le glissement
OrbitControls dans le canevas, la lecture d’un GLB Draco + KTX2 Basis,l’AnimationMixer d’un GLB animé et la carte 3D de l'évolution.
Sans cette variable, ces scripts coupent WebGL et vérifient le repli PNG/SVG.
`verify:viewer-webgl` ouvre le visualiseur 3D du Journal, charge un petit GLB triangulaire local,
vérifie le contexte WebGL 2 actif, l’absence de repli ou d’alerte, plus de 0,2 % de pixels clairs
et plus de 0,1 % de pixels colorés dans la capture du canevas, et l’absence d’erreur console ou
de page, sans variable d’environnement.

GitHub Actions (`.github/workflows/ci.yml`) exécute cette suite, mesure la couverture des
tests unitaires (`npm run test:coverage`), publie le rapport HTML en artefact
`couverture-html`, construit l'application, puis lance les tests
Electron d'effacement (`npm run verify:wipe`), d'arrêt du chat (`npm run verify:chat-ui`), du
sélecteur de modèle du chat (`npm run verify:chat-model-ui`), de la page Agent (`npm run verify:agent-ui`), des parcours des pages (`npm run verify:pages-ui`),
du panneau Magnitude (`npm run verify:magnitude-ui`), du panneau Sculta
(`npm run verify:sculta-ui`), du visualiseur 3D local en WebGL (`npm run verify:viewer-webgl`), des ajouts AFFiNE (`npm run verify:affine-ui`) et du POC
BlockSuite (`npm run verify:blocksuite-poc`).

Le workflow séparé `.github/workflows/rea-analysis.yml` s'exécute à la demande
(`workflow_dispatch`). Il installe REA 7.1.0, construit l'application Windows non empaquetée,
analyse `release/win-unpacked/resources/app.asar` et publie le rapport JSON dans l'artefact
`rea-analysis`, conservé 7 jours.

Pour tester un vrai fournisseur, sans écrire la clé dans le projet :

```bash
NEXUS_LIVE_URL=https://exemple/v1 NEXUS_LIVE_API_KEY=sk-... npm run verify:live
```

Le test liste les modèles, lance une tâche, vérifie le flux, le juge, la mémoire du chat et
l'arrêt en plein texte. Il utilise un dossier temporaire et supprime tout à la fin.

## Où sont les données

`%APPDATA%\NEXUS-01\nexus-01-data.json`

Le journal technique chiffré est dans `%APPDATA%\NEXUS-01\nexus-01.log`. La clé locale des
artefacts est dans `nexus-key.enc`, protégée par Windows.

**Paramètres → Effacer toutes mes données** supprime les données, la clé API, la clé locale des
artefacts, le coffre, les exécutions, les traces, l'audit, l'index, la mémoire projet, les
propositions, les plannings, les métriques, les sauvegardes complètes, le journal technique et le
reste des fichiers de travail, puis rouvre l'assistant. Une nouvelle clé locale aléatoire est
recréée aussitôt, sans lien avec les données effacées. Par défaut, les copies de secours locales
(`nexus-01-data.json.sauvegarde-*`), le dossier Obsidian et le cache du navigateur restent sur le
disque. La case « Supprimer aussi les copies de secours locales » de la confirmation efface aussi
ces copies. Les copies contiennent les données chiffrées et la clé chiffrée. Supprimer
`%APPDATA%\NEXUS-01` retire tout. Les pages
**Confidentialité** et **Conditions** sont dans l'application et rappellent ce qui est stocké, qui
paie les appels et quelles licences s'appliquent.

Menu **Fichier → Exporter les données** produit un fichier JSON chiffré par Windows (DPAPI), sans
la clé API, et écrit de façon atomique. Seul NEXUS-01, sur le compte Windows qui l'a créé, peut le
relire. L'export est refusé si le chiffrement Windows est indisponible : aucun fichier en clair
n'est produit. L'historique est borné (300 tâches, 400 messages, 600 événements) pour garder un
fichier léger.

**Paramètres → Sauvegarde complète** copie le fichier de données chiffré, qui contient les clés API
et la clé réseau Magnitude chiffrées, le coffre chiffré, la clé locale des artefacts protégée par
Windows et les fichiers de
travail chiffrés (traces, audit, journal du coffre, index, mémoire projet, propositions, plannings,
métriques, budget, auto-évolution, autonomie, notifications, transactions, captures, exécutions,
pool de clés API par modèle).
Le manifeste de la sauvegarde et le cerveau Obsidian en clair, s'il est activé, ne sont pas
chiffrés. Le dossier de sauvegarde n'est pas chiffré en entier. Restaurer sur le même compte
Windows remet les clés API et la clé réseau Magnitude ; sur un autre compte, le fichier de données
est illisible.

Au démarrage, un ancien fichier local en clair et les anciens artefacts de travail en clair
(artefacts, journaux, index et anciennes sauvegardes complètes) sont réécrits chiffrés dès que le
chiffrement Windows est disponible. Sans chiffrement Windows, l'application reste utilisable en
mémoire mais aucune modification, aucun artefact et aucun export n'est écrit sur le disque.

**Paramètres → Restaurer une sauvegarde** remet un export en place. Un export ne contient pas la
clé API : il faut la saisir de nouveau. La sauvegarde complète a son propre bouton de restauration
dans **Paramètres → Sauvegarde complète et test de restauration**.

Si le fichier chiffré ne peut plus être lu (autre compte Windows), l'application ne l'écrase
pas. Elle propose de quitter ou de démarrer une base vide, en gardant une copie du fichier
précédent dans le même dossier.

Cette copie se restaure depuis l'application, sans passer par l'explorateur Windows :
**assistant → Sauvegardes locales** après une base vide, ou **Paramètres → Sauvegardes
locales** à tout moment. Une copie chiffrée ne s'ouvre qu'avec le compte Windows d'origine.

## Mémoire Obsidian

L'assistant de premier lancement crée le cerveau de l'agent : vous choisissez le dossier
(`Documents\OmniAgent_Brain` par défaut) et l'espace alloué (200 Mo, 500 Mo, 1 Go, 2 Go, 5 Go,
ou une valeur libre en Mo ou en Go). Le dossier, `00_CORTEX_INDEX.md` et les dossiers
`01_Sources`, `02_Knowledge`, `04_Journal`, `40_Taches` et `50_Conversations` sont créés au
démarrage de l'agent. Vous pouvez installer Obsidian avec winget depuis cette étape ;
l'installation est facultative et n'empêche pas de continuer.

Le cerveau contient les notes Markdown reliées des sources, des connaissances, du journal, des
tâches et des échanges. Chaque note porte des tags et un lien vers l'index. Les notes sont en
clair : ne les mettez pas dans un dossier partagé. « Effacer toutes mes données » ne supprime
pas le cerveau.

- `00_CORTEX_INDEX.md` : index des notes, avec les sections Connaissances, Sources, Journal,
  Tâches et Conversations.
- `01_Sources` : pages web et sources enregistrées par l'agent.
- `02_Knowledge` : connaissances durables écrites par l'outil `obsidian_remember`.
- `04_Journal` : journal des exécutions de l'agent.
- `40_Taches` : tâches terminées ou arrêtées et réponses retenues.
- `50_Conversations` : échanges du chat.

L'agent peut chercher dans le cerveau avec `obsidian_search` et lire son état avec
`obsidian_status`.

Avant chaque tâche ou chat, l'agent relit jusqu'à 3 notes récentes ou liées à la demande et les
ajoute au contexte. La lecture est bornée à environ 3 200 caractères.

Avant chaque écriture, l'application calcule la taille du dossier. Si la limite est atteinte, la
note n'est pas écrite et une alerte « Cerveau plein » s'affiche avec un bouton vers les
paramètres pour agrandir l'espace. Dans **Paramètres → Cerveau et mémoire Obsidian**, vous pouvez
changer de dossier, modifier la taille allouée et voir l'espace utilisé.

Un vault lent ou inaccessible est ignoré après un court délai, sans bloquer la tâche.
L'écriture d'une note se fait en arrière-plan : elle ne retarde pas la réponse.

## Budget quotidien

Paramètres → **Budget quotidien** plafonne les appels et les jetons de la journée. `0` signifie
« pas de plafond ». Un appel est une requête envoyée à un modèle, juge compris. L'application
refuse une tâche qui dépasserait le plafond d'appels, et refuse de démarrer quand le plafond de
jetons est déjà atteint. Les prix restent ceux de votre fournisseur : l'application plafonne les
unités qu'elle contrôle, pas la facture.

## Sécurité

- La clé API et tout le fichier local sont chiffrés par Windows (DPAPI, via `safeStorage`). Les
  artefacts de travail sont chiffrés en AES-256-GCM avec une clé locale aléatoire protégée par
  Windows. Si le chiffrement Windows est indisponible ou échoue, aucune donnée ni aucun artefact
  n'est écrit en clair : l'écriture est annulée, le fichier précédent reste intact, les
  modifications restent en mémoire et une alerte claire s'affiche.
- L'extraction de documents (PDF, DOCX, XLSX) est bornée : taille du fichier, nombre d'entrées,
  taille par entrée et volume décompressé total. Les archives ou flux compressés piégés sont
  refusés.
- Aucun port réseau n'est ouvert : l'interface parle au noyau par IPC, avec un pont limité.
- Rendering isolé (`contextIsolation`), `sandbox` actif, pas de Node dans la page.
- CSP stricte dans le build (`script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self' blob:`, `img-src 'self' data:`, `connect-src 'none'`), navigation externe bloquée : seuls les liens `http(s)` et `mailto` sont ouverts par le système. Les décodeurs WASM de three.js sont intégrés au build local ; les textures GLB sont converties en data URL locale.
- Aucune permission du navigateur n'est accordée, les webviews et devtools sont refusés en production.
- Les imports du processus principal sont validés et bornés (longueur, URL, plage numérique).
- `http://` n'est accepté que pour `localhost`, `127.0.0.1` et `[::1]` (utile pour Ollama).
- L'outil web n'accepte que des adresses HTTPS publiques. Il résout le DNS avant chaque requête
  et recontrôle chaque redirection. Les adresses privées, locales et IPv6 privées sont refusées.
- Les outils de fichiers restent confinés au dossier autorisé. Les actions sensibles demandent
  confirmation.

## Comment les réponses sont classées

1. Chaque modèle actif tiré au sort (tirage pondéré par son poids) reçoit la demande.
2. Si au moins deux modèles répondent, un modèle juge les note de 0 à 100. Un modèle ne se note
   jamais lui-même : le juge est choisi hors du lot.
3. Sans juge, l'application utilise une estimation : latence plus longueur. L'interface affiche
   « estimation » pour ne pas tromper.
4. Le premier score devient la réponse retenue. Les statistiques des modèles sont mises à jour.

Si vous arrêtez pendant le classement, la question et les réponses déjà reçues restent dans
l'historique. Elles prennent l'estimation locale, sans juge.

## Le cycle d'optimisation

Le génome contient quatre gènes, tous utilisés :

- `mutation_rate` : amplitude des ajustements de poids.
- `selection` : quels modèles sont ajustés (tournoi, softmax, élitiste).
- `exploration` : probabilité d'ajuster un modèle hors sélection.
- `crossover_rate` : probabilité de recombiner les deux meilleurs modèles.

Le cycle écrit chaque changement dans le journal. Fitness = moyenne des scores pondérée par les
poids, en pourcentage.

## Licence

Logiciel propriétaire, tous droits réservés. Voir `LICENSE`.

NEXUS-01 utilise three.js 0.187.0 pour le visualiseur 3D local et la carte 3D de l’évolution,
sous licence MIT, Copyright © 2010-2026 three.js authors. Le texte complet est fourni dans
`node_modules/three/LICENSE` après installation ; la page Conditions de l’application le
mentionne aussi.

## Structure

```
electron/              noyau (pas de dépendance externe, uniquement Node)
  main.cjs             fenêtre, menu, sécurité, export
  preload.cjs          pont IPC limité
  ipc.cjs              canaux validés
  ipc-guard.cjs        contrôle de l'appelant IPC
  core.cjs             orchestration, juge, évolution, arrêt des runs
  history.cjs          mémoire bornée du chat
  ai.cjs               appels HTTP au fournisseur (normal et flux)
  requests.cjs         fournisseurs, routes et clés masquées
  sse.cjs              lecture des événements du flux
  context.cjs          budget de jetons et résumé du fil
  store.cjs            stockage local atomique et chiffrement
  artifacts.cjs        chiffrement des artefacts de travail et migration
  validate.cjs         bornage des entrées
  scoring.cjs          juge et estimation
  routing.cjs          tirage pondéré et catégories
  logger.cjs           journal local
  errors.cjs           erreurs publiques
  Agent :
  agent.cjs            boucle ReAct, outils, pause, reprise, annulation
  tools.cjs            boîte à outils (58 outils classés)
  sculta.cjs           moteur CAO Sculta externe (statut, évaluation, lint, atelier, export, impression)
  sculta-library.cjs   bibliothèque CAO chiffrée et liens vers le cerveau Obsidian
  mcp.cjs              client MCP stdio générique (serveurs configurés par l'utilisateur)
  capabilities.cjs     contrat des capacités, risques et portées
  validate-tools.cjs   validation des arguments d'outils
  react-parser.cjs     lecture des appels d'outils
  approval.cjs         confirmations des actions sensibles
  autonomy.cjs         cycles autonomes et limite quotidienne
  scheduler.cjs        tâches planifiées (une fois, quotidien, hebdo, intervalle)
  project-memory.cjs   mémoire projet
  memory-bank.cjs      mémoire apprenante locale (concepts Hindsight adaptés)
  ipc-memory-bank.cjs  canaux IPC de la mémoire apprenante
  memory.cjs           cerveau Obsidian, sources, modèles 3D, journal, tâches, chats
  proposals.cjs        propositions (note, fichier, commande)
  evolution.cjs        auto-évolution autonome encadrée, mesures et retrait
  skills.cjs           compétences versionnées sans script
  commands.cjs         commandes utilisateur /nom
  context.cjs          compaction et archives chiffrées
  snapshots.cjs        snapshots chiffrés du dossier autorisé
  instructions.cjs     confiance AGENTS.md
  hooks.cjs            hooks utilisateur locaux
  connections.cjs      connexions nommées sans identifiants
  suggestions.cjs      suggestions de question suivante
  evolution.cjs        propositions, mesures et retrait
  library-pack.cjs     fiches compactes, sources et installation de la bibliothèque
  model-presets.cjs    trio dynamique de modèles candidats pour l’évolution du noyau
  budget.cjs           budgets et coûts
  notifications.cjs    notifications
  traces.cjs           traces des exécutions
  audit.cjs            journal d'audit
  metrics.cjs          métriques et anomalies
  backup.cjs           sauvegardes, test de restauration et restauration
  Outils locaux et sécurité :
  fs-tools.cjs         fichiers dans le dossier autorisé
  web-tools.cjs        recherche et lecture web (HTTPS public, DNS et redirections contrôlés)
  browser-tools.cjs    navigateur intégré et domaines autorisés
  shell-tools.cjs      commandes shell avec confirmation
  extract.cjs          extraction de texte bornée (PDF, DOCX, XLSX ; MarkItDown optionnel)
  markitdown.cjs       adaptateur MarkItDown local optionnel (CLI ou Python), sans shell
  doc-index.cjs        index et recherche documentaire
  ocr.cjs              OCR Tesseract des images
  mcp.cjs              sessions MCP persistantes, liste blanche et transport local
  mcp-policy.cjs       liste blanche, blocage des outils sensibles et contrôle des chemins
  mcp-media.cjs        images et artefacts MCP locaux (Captures, taille, SHA-256, base64)
  snow-shot.cjs        capture directe Snow Shot et OCR local complémentaire
  hex.cjs              Hex lecture seule : statut, réunions, audio, dictée, vocabulaire
  hex-library.cjs      historique de dictée Hex et captures .hexannotation
  vault.cjs            coffre AES-256-GCM et scrypt
  paths.cjs            confinement des chemins et adresses privées
  security.cjs         masquage des secrets
src/                   interface React (pages, composants agent, pont IPC)
  components/model-viewer/  visualiseur 3D local (moteur three.js différé, chargeurs, décodeurs WASM)
  components/evolution-map/ carte 3D en lecture seule de l'évolution
packs/                 catalogues locaux (ecc, bibliotheque libre CC BY 4.0, snow-shot et hex statiques)
  pages/Agent.tsx      page Agent à 12 onglets
scripts/               vérifications locales et tests Electron
test/                  tests unitaires du noyau et de l'agent
```

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) : modules, frontières et règles vérifiées.
- [`docs/SECURITY.md`](docs/SECURITY.md) : protections Electron, données et réseau.
- [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) : règles et corrections d'accessibilité.
- [`docs/TESTING.md`](docs/TESTING.md) : commandes, organisation des tests et couverture.
- [`docs/REVUE_VISUELLE.md`](docs/REVUE_VISUELLE.md) : revue des captures d'écran.

## Fine-tuning LoRA : condition préalable

Le fine-tuning LoRA n’est pas activé. Il ne se justifie que si les évaluations montrent un
plafond stable que la mémoire (notes Obsidian, bibliothèque indexée) et les procédures
(compétences, commandes, réglages) ne règlent pas. Avant d’envisager LoRA :

1. lancer les 21 scénarios d’évaluation avec 2 à 3 essais et un juge ; le candidat et le juge
   reçoivent le contexte NEXUS (notes, compétences, commandes, noms d’outils) sans autorité sur la sécurité ;
2. constater un échec répété sur une même famille de tâches malgré des notes et procédures
   ajoutées ;
3. vérifier que le plafond ne vient pas du fournisseur, du budget ou d’un prompt trop long ;
4. comparer les trois modèles candidats ; LoRA ne devient utile que si aucun modèle disponible
   ne dépasse le plafond sans lui.

Les données d’entraînement restent locales et ne quittent pas la machine sans accord explicite.

## Tests et couverture

- Suites d'auto-évolution (6 fichiers, 24 tests) : `test/evolution-measurement.test.ts` (seuils de réussite et de coût, 4 exécutions minimum, stabilité), `test/evolution-rollback-integrity.test.ts` (retrait exact et échec sans état à moitié modifié), `test/evolution-loop-guards.test.ts` (limite quotidienne, blocage de 7 jours, aucun retrait automatique, reprise après échec partiel), `test/evolution-resilience.test.ts` (5 000 métriques et 5 000 traces, trace corrompue, magasins verrouillés puis restaurés, absence de secrets), `test/evolution-statistics.test.ts` (taux de fausses alertes, comparaison par modèle et par type de tâche, historique des mesures) et `test/ui-evolution-journey.test.ts` (parcours jsdom avec alerte `role="alert"`, toast, retrait confirmé et audit).
- Le parcours Electron réel `npm run verify:agent-ui` couvre l'alerte de mesure dégradée : 4 métriques en échec après application, second scan, alerte `role="alert"`, toast, aucun retrait automatique, puis retrait manuel de toutes les évolutions et audit.
- 687 tests unitaires et UI passent (75 fichiers réussis, 4 fichiers ignorés) ; 13 tests sont ignorés sans installation : 10 tests d'intégration externes sans binaire (Sculta Print, Hex, Snow Shot) et 3 tests MarkItDown réels optionnels (XLS, MSG et index documentaire).
- Le visualiseur 3D local et la carte 3D de l'évolution sont couverts par `test/model-viewer.test.ts` (9 tests, dont la conversion des textures GLB en data URL et l'absence de couplage auto-évolution), `test/model-loaders.test.ts` (6 tests), `test/viewer-engines.test.ts` (8 tests avec un faux module three.js : cycle complet du moteur WebGL 2, sélection, coupe, arêtes, AnimationMixer, nettoyage), `test/helpers/glb.ts`, les parcours UI Chat, Journal, Atelier et Évolution, et `test/sculta-extensions.test.ts` (GLB temporaire valide, optionnel, invalide et trop gros).
- Couverture mesurée sur `electron/**/*.cjs` et `src/**/*.{ts,tsx}` : lignes 88,14 %, instructions 85,48 %, fonctions 82,01 %, branches 77,00 %.
- `electron/main.cjs` est testé avec une fausse API Electron dans `test/main-electron.test.ts` (protections de fenêtre, menus, export et erreurs).
- Seuils minimaux appliqués par `npm run test:coverage` : lignes 83 %, instructions 81 %, fonctions 80 %, branches 75 %.

## Problèmes courants

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| « Clé API refusée (401) » | Clé fausse ou expirée | Saisir une nouvelle clé dans Paramètres |
| « Délai dépassé » | Modèle lent ou réseau coupé | Augmenter le délai, réduire le nombre de modèles |
| Aucun modèle listé après le test | Le service ne publie pas `/models` | Ajouter l'identifiant à la main |
| « Aucun modèle actif » | Tous désactivés | Hub des modèles → Activer |
| Ollama local | Aucune clé réelle | Saisir une valeur factice, ex. `ollama` |

## Limites connues

- Une seule conversation enregistrée.
- Pas de pièces jointes dans le chat. L'agent lit les fichiers et les images du dossier autorisé.
- Le flux dépend du fournisseur. S'il ignore `stream`, la réponse arrive d'un seul bloc.
- Les statistiques sont locales à ce poste.
