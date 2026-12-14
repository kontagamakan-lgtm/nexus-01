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
- Le fichier local est chiffré par Windows quand le chiffrement est disponible.
- Elle note les réponses avec un modèle juge. Sans juge disponible, elle le dit et utilise une
  estimation basée sur la latence et la longueur (`score_source: heuristique`).
- Elle stocke les tâches, messages, scores et réglages dans un fichier local.
- Le cycle d'optimisation modifie des paramètres locaux (poids, température, génome). Il ne
  réentraîne aucun modèle.

## Ce que l'application ne fait pas

- Pas de compte, pas de serveur NEXUS-01, pas de télémétrie.
- Pas de lecture de fichiers ni d'images : seul le texte est envoyé.
- Pas de clé API fournie : vous devez en saisir une.

## Prérequis

- Windows 10 ou 11, 64 bits.
- Node.js 20 ou plus récent pour compiler.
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

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur Vite seul (navigation impossible : l'interface a besoin d'Electron) |
| `npm run dev:app` | Vite + fenêtre Electron |
| `npm run build` | Vérification TypeScript puis build de l'interface |
| `npm start` | Lance l'application déjà compilée |
| `npm run smoke` | Test de démarrage sans fenêtre visible |
| `npm run verify:wipe` | Efface les données de démonstration, vérifie l'assistant, puis restaure la copie locale |
| `npm run test` | 64 tests unitaires puis le scénario complet |
| `npm run test:unit` | Tests unitaires seuls |
| `npm run verify:local` | Vérifie le noyau de bout en bout avec un faux fournisseur local |
| `npm run verify:live` | Teste un vrai fournisseur : liste, flux, juge, mémoire, arrêt |
| `npm run check` | Lint, types, tests : tout ce que fait l'intégration continue |

La même suite tourne dans GitHub Actions (`.github/workflows/ci.yml`).

Pour tester un vrai fournisseur, sans écrire la clé dans le projet :

```bash
NEXUS_LIVE_URL=https://exemple/v1 NEXUS_LIVE_API_KEY=sk-... npm run verify:live
```

Le test liste les modèles, lance une tâche, vérifie le flux, le juge, la mémoire du chat et
l'arrêt en plein texte. Il utilise un dossier temporaire et supprime tout à la fin.
| `npm run lint` | ESLint sur `src`, `electron`, `test` |
| `npm run icon` | Régénère `build/icon.png` et `build/icon.ico` |

## Où sont les données

`%APPDATA%\NEXUS-01\nexus-01-data.json`

Le journal est dans `%APPDATA%\NEXUS-01\nexus-01.log`.

**Paramètres → Effacer toutes mes données** supprime les tâches, messages, modèles, réglages et
la clé, puis rouvre l'assistant. Les pages **Confidentialité** et **Conditions** sont dans
l'application et rappellent ce qui est stocké, qui paie les appels et quelles licences s'appliquent.

Menu **Fichier → Exporter les données** produit un JSON sans la clé. Le fichier est chiffré par
Windows (DPAPI) quand le chiffrement est disponible, et écrit de façon atomique. L'historique est
borné (300 tâches, 400 messages, 600 événements) pour garder un fichier léger.

**Paramètres → Restaurer une sauvegarde** remet un export en place. La clé API n'est jamais
restaurée : il faut la saisir de nouveau.

Si le fichier chiffré ne peut plus être lu (autre compte Windows), l'application ne l'écrase
pas. Elle propose de quitter ou de démarrer une base vide, en gardant une copie du fichier
précédent dans le même dossier.

Cette copie se restaure depuis l'application, sans passer par l'explorateur Windows :
**assistant → Sauvegardes locales** après une base vide, ou **Paramètres → Sauvegardes
locales** à tout moment. Une copie chiffrée ne s'ouvre qu'avec le compte Windows d'origine.

## Mémoire Obsidian

Paramètres → **Mémoire Obsidian** transforme les tâches et les échanges en notes Markdown
reliées. Au premier lancement, l'application propose d'installer Obsidian avec winget, puis de
créer un vault `OmniAgent_Brain` dans Documents. Vous pouvez choisir un autre dossier.

Le vault contient `00_CORTEX_INDEX.md`, `40_Taches` et `50_Conversations`. Chaque note porte des
tags et un lien vers l'index. Les notes sont en clair : ne les mettez pas dans un dossier
partagé. « Effacer toutes mes données » ne supprime pas le vault.

## Budget quotidien

Paramètres → **Budget quotidien** plafonne les appels et les jetons de la journée. `0` signifie
« pas de plafond ». Un appel est une requête envoyée à un modèle, juge compris. L'application
refuse une tâche qui dépasserait le plafond d'appels, et refuse de démarrer quand le plafond de
jetons est déjà atteint. Les prix restent ceux de votre fournisseur : l'application plafonne les
unités qu'elle contrôle, pas la facture.

## Sécurité

- La clé API et tout le fichier local sont chiffrés par Windows (DPAPI, via `safeStorage`).
- Aucun port réseau n'est ouvert : l'interface parle au noyau par IPC, avec un pont limité.
- Rendering isolé (`contextIsolation`), `sandbox` actif, pas de Node dans la page.
- CSP stricte dans le build, navigation externe bloquée, liens ouverts dans le navigateur.
- Aucune permission du navigateur n'est accordée, les webviews et devtools sont refusés en production.
- Les imports du processus principal sont validés et bornés (longueur, URL, plage numérique).
- `http://` n'est accepté que pour `localhost` (utile pour Ollama).

## Comment les réponses sont classées

1. Chaque modèle actif tiré au sort (tirage pondéré par son poids) reçoit la demande.
2. Si au moins deux modèles répondent, un modèle juge les note de 0 à 100. Un modèle ne se note
   jamais lui-même : le juge est choisi hors du lot.
3. Sans juge, l'application utilise une estimation : latence plus longueur. L'interface affiche
   « estimation » pour ne pas tromper.
4. Le premier score devient la réponse retenue. Les statistiques des modèles sont mises à jour.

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
electron/          noyau (pas de dépendance externe, uniquement Node)
  main.cjs         fenêtre, menu, sécurité, export
  preload.cjs      pont IPC limité
  ipc.cjs          canaux validés
  core.cjs         orchestration, juge, évolution, arrêt des runs
  history.cjs      mémoire bornée du chat
  ai.cjs           appels HTTP au fournisseur (normal et flux)
  sse.cjs          lecture des événements du flux
  store.cjs        stockage local atomique et chiffrement
  validate.cjs     bornage des entrées
  scoring.cjs      juge et estimation
  routing.cjs      tirage pondéré et catégories
src/               interface React
test/              tests unitaires du noyau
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
- Pas de pièces jointes ni d'images.
- Le flux dépend du fournisseur. S'il ignore `stream`, la réponse arrive d'un seul bloc.
- Les statistiques sont locales à ce poste.
