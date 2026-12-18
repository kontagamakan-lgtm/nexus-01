# NEXUS-01

Application Windows pour comparer plusieurs modèles d'IA sur une même demande.

Vous posez une question. L'application l'envoie à plusieurs modèles en parallèle, note les
réponses, en retient une et enregistre les scores. Un cycle d'optimisation ajuste ensuite les poids
et les températures des modèles.

## Aperçu

| Console | Chat |
| --- | --- |
| ![Console](docs/screenshots/console.png) | ![Chat](docs/screenshots/chat.png) |

Autres captures dans `docs/screenshots/` : modèles, évolution, journal, paramètres.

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

## Agent NEXUS-01

La page **Agent** comporte 9 onglets : Tâche et autonomie, Planification, Mémoire projet,
Coffre, Documents et OCR, Propositions, Compétences et options, Traces et audit, Atelier 3D.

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
- **Coffre** : stockage local chiffré (AES-256-GCM, clé dérivée par scrypt), verrouillé après
  5 échecs.
- **Propositions** : l'agent prépare une note, une écriture de fichier ou une commande shell.
  Rien n'est exécuté avant votre approbation.
- **Traces, audit et métriques** : historique des exécutions, journal d'audit et suivi des
  anomalies.
- **Sauvegardes** : copie complète des données, du coffre et du cerveau, avec test de
  restauration et empreintes SHA-256.
- **Auto-évolution bornée** : seuls les propositions et les réglages autorisés changent le
  comportement, après validation humaine. Les types de propositions sont `propose_skill` et
  `propose_command`, en plus des notes et des réglages sûrs existants. Les 5 réglages actuels,
  les notes, les cycles par jour, la déduplication sur 7 jours et la validation humaine sont
  conservés. L’agent n’écrit jamais directement le prompt système, les hooks,
  `capabilities.cjs`, les prix, les identifiants ou les compétences. Une compétence ne contient
  aucun script exécutable.
- **Compétences et commandes** : compétences versionnées en lecture/import `SKILL.md`, sans
  script ; commandes utilisateur `/nom` avec `$ARGUMENTS`, versions et restauration. Un onglet
  **Compétences et options** permet de les gérer, avec l’état de confiance `AGENTS.md`, les
  snapshots, les connexions nommées et les hooks.
- **Mesure et retrait** : chaque évolution appliquée est mesurée après au moins 4 exécutions à
  partir des commandes utilisateur et du flux JSONL. Si la réussite baisse de plus de 25 points
  ou si le coût monte anormalement (plus de ×1,5 avec au moins 0,001 $ de plus), une proposition
  de retrait est créée. Le retrait reste soumis à validation humaine et réversible.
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
modélisation 3D en ligne de commande. Le binaire n'est pas fourni : installez la CLI Sculta
séparément, puis définissez `NEXUS_SCULTA_BIN` si la commande `sculta` n'est pas dans le PATH.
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
de 5 serveurs maximum (`name`, `command`, `args`, `enabled`). L'agent obtient 2 outils :
`mcp_list_tools` et `mcp_call_tool` (confirmation obligatoire, journal d'audit). Chaque serveur
est lancé à la demande, sans shell ; les fichiers `.cmd` et `.bat` sont refusés. Un serveur MCP
Sculta (`sculta-mcp`) ou `sculta-print --mcp` peut être configuré ainsi, avec un binaire ou un
script Node.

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
| `npm run verify:agent-ui` | Ouvre la page Agent dans Electron et vérifie les 8 onglets, la confirmation, les réglages et l'audit |
| `npm run verify:sculta-ui` | Ouvre Paramètres, Agent, Chat et Journal dans Electron avec de fausses CLI Sculta et sculta-print et un faux serveur MCP : panneau, Atelier 3D, bibliothèque, impression et outils |
| `npm run test` | Tests unitaires, puis le scénario complet |
| `npm run test:unit` | Tests unitaires seuls |
| `npm run test:coverage` | Tests unitaires avec couverture de `electron/` et `src/` (rapport texte et HTML dans `coverage/`) |
| `npm run test:integration:sculta-print` | Test d’intégration optionnel avec un vrai binaire `sculta-print` : profils, 3MF multi-couleur et pièces modificateurs. Ignoré avec un message si `NEXUS_SCULTA_PRINT_BIN` et `sculta-print` sont absents |
| `npm run verify:local` | Vérifie le noyau de bout en bout avec un faux fournisseur local |
| `npm run verify:live` | Teste un vrai fournisseur : liste, flux, juge, mémoire, arrêt |
| `npm run check` | Lint, types et tests locaux, sans Electron |
| `npm run lint` | ESLint sur `src`, `electron`, `test` |
| `npm run icon` | Régénère `build/icon.png` et `build/icon.ico` depuis `public/favicon.svg` |

GitHub Actions (`.github/workflows/ci.yml`) exécute cette suite, mesure la couverture des
tests unitaires (`npm run test:coverage`), publie le rapport HTML en artefact
`couverture-html`, construit l'application, puis lance les tests
Electron d'effacement (`npm run verify:wipe`), d'arrêt du chat (`npm run verify:chat-ui`), de
la page Agent (`npm run verify:agent-ui`), des parcours des pages (`npm run verify:pages-ui`),
du panneau Magnitude (`npm run verify:magnitude-ui`) et du panneau Sculta
(`npm run verify:sculta-ui`).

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
métriques, budget, auto-évolution, autonomie, notifications, transactions, captures, exécutions).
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
- CSP stricte dans le build, navigation externe bloquée : seuls les liens `http(s)` et `mailto` sont ouverts par le système.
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
  memory.cjs           cerveau Obsidian, sources, modèles 3D, journal, tâches, chats
  proposals.cjs        propositions (note, fichier, commande)
  evolution.cjs        auto-évolution bornée, mesures et retrait
  skills.cjs           compétences versionnées sans script
  commands.cjs         commandes utilisateur /nom
  context.cjs          compaction et archives chiffrées
  snapshots.cjs        snapshots chiffrés du dossier autorisé
  instructions.cjs     confiance AGENTS.md
  hooks.cjs            hooks utilisateur locaux
  connections.cjs      connexions nommées sans identifiants
  suggestions.cjs      suggestions de question suivante
  evolution.cjs        propositions, mesures et retrait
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
  extract.cjs          extraction de texte bornée (PDF, DOCX, XLSX)
  doc-index.cjs        index et recherche documentaire
  ocr.cjs              OCR Tesseract des images
  vault.cjs            coffre AES-256-GCM et scrypt
  paths.cjs            confinement des chemins et adresses privées
  security.cjs         masquage des secrets
src/                   interface React (pages, composants agent, pont IPC)
  pages/Agent.tsx      page Agent à 9 onglets
scripts/               vérifications locales et tests Electron
test/                  tests unitaires du noyau et de l'agent
```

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
