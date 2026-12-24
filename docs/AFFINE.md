# Ajouts inspirés d’AFFiNE dans NEXUS-01

Analyse et ajouts du 21 décembre 2026. Source d’inspiration :
`https://github.com/toeverything/affine` (branche `canary`, version `0.27.5`,
dernière release `v0.27.4`).

## Licence et périmètre

- Le code AFFiNE hors `packages/backend` et `packages/common/native` est sous
  licence **MIT** (Copyright (c) 2022-present TOEVERYTHING PTE. LTD. and
  affiliates).
- `packages/backend/server` (dont le Copilot et le serveur MCP) et
  `packages/common/native` (`y-octo`/OctoBase) sont sous licence **AFFiNE
  Enterprise Edition (EE)**. Aucun code de ces dossiers n’est repris.
- Les paquets npm `@blocksuite/*` (dont `@blocksuite/affine@0.22.4`) sont MIT.
  Le POC séparé utilise le paquet npm réel, chargé à la demande dans un chunk
  distinct ; le serveur AFFiNE, le backend, le Copilot EE et le MCP ne sont pas
  embarqués. La version npm `0.22.4` reste en retard sur le dépôt `0.27.5`.

## Ce qui est ajouté

| Ajout | Emplacement | Rôle |
|---|---|---|
| Pack Markdown AFFiNE | `packs/affine/`, `electron/affine-pack.cjs`, canaux `affine:list` et `affine:import`, carte **Revue** | 5 compétences et 2 commandes originales, synchronisation automatique au démarrage, import manuel audité, épingles SHA-256, source `affine` distincte de `evolution`. |
| Modèles de documents | `packs/affine/skills/affine-modeles-documents.md` | Six modèles texte : journal quotidien, Cornell, one-pager, fiche de lecture, plan de projet, page wiki. |
| Palette Ctrl+K | `src/components/CommandPalette.tsx`, `src/components/Layout.tsx` | Recherche et navigation en lecture seule dans les commandes, compétences, documents, modèles et réglages existants. Les propositions de l’auto-évolution apparaissent sans code supplémentaire. |
| Copilote documentaire | `skills/affine-copilote-documentaire.md`, commandes `/affine-doc` et `/affine-plan` | Résumer, planifier, réécrire, traduire, carte mentale, tableau, présentation. Validation humaine avant écriture, contenu lu traité comme donnée non fiable. |
| Journal et liens Obsidian | `skills/affine-journal-liens.md` | Note datée, liens `[[...]]`, recherche de décisions par date via `obsidian_search` et `obsidian_remember`. Aucun nouveau stockage. |
| Recherche documentaire enrichie | `electron/doc-index.cjs`, `src/components/agent/DocsPanel.tsx` | Liens Markdown `[[note]]` et `[libellé](chemin.md)`, rétroliens, documents proches par recouvrement de termes locaux. Pas d’embeddings cloud, pas de 63e outil. |
| Éditeur de blocs local (POC) | `src/components/agent/AffineBlockEditorPoc.tsx`, `electron/affine-editor.cjs` | Blocs paragraphe, titre, listes, code, encadré, citation, LaTeX, tableau Markdown, image data URL et séparateur. Chargé à la demande dans l’onglet **Documents et OCR**. |
| Adaptateurs Markdown / HTML / PDF | `src/lib/affine-markdown.ts`, UI de l’éditeur | Import Markdown, export Markdown, export HTML échappé et impression PDF via `window.print()`. |
| POC BlockSuite réel séparé | `src/components/agent/BlockSuiteEditorPoc.tsx`, `src/components/agent/blocksuite-poc.css`, `src/types/blocksuite-poc.d.ts`, `vite.config.ts`, `scripts/verify-blocksuite-poc.cjs` | Vrai `@blocksuite/affine@0.22.4` chargé par `lazy()` derrière le bouton « Ouvrir le POC BlockSuite » de l’onglet **Documents et OCR**. Modes Page, Edgeless (whiteboard) et Data View interactif, données en mémoire uniquement, aucun réseau. |
| Tableau blanc et Data View légers | `skills/affine-plan-tableau-blanc.md`, commande `/affine-plan` | Plans Mermaid ou SVG, tableaux Markdown, kanban et fiches galerie, sans canevas interactif ni dépendance lourde. |
| MCP AFFiNE | `packs/affine/reference/mcp-externe.md` | Documentation seulement : endpoint MCP dans le backend EE, transport HTTP, client NEXUS stdio. Non branché. |

## Stockage et sauvegarde

Les documents de l’éditeur POC local sont stockés dans l’artefact scellé
`affine-docs.json`. Ce fichier est enregistré dans `artifacts.cjs`,
`backup.cjs` et `store-wipe.cjs` : il est sauvegardé, vérifié, restauré et
effacé avec les autres artefacts. Le POC BlockSuite réel reste volontairement
en mémoire : il ne lit ni n’écrit `affine-docs.json` et disparaît à sa
fermeture.

## Vérification d’interface automatisée

Commande : `npm run build && npm run verify:affine-ui` (fenêtre Electron réelle,
preload et backend réels, dossiers temporaires, chiffrement AES-256-GCM,
aucun appel réseau ; rapport JSON `AFFINE_UI` sur stdout, code de sortie 0 si
le parcours est valide).

Le script `scripts/verify-affine-ui.cjs` vérifie :

- **Pack AFFiNE dans Revue** : catalogue « Pack AFFiNE (7) » (5 compétences,
  2 commandes), attribution MIT, 7 boutons « Importer » ; sélection de
  `/affine-plan` et de « Structurer un wiki et une base documentaire » puis
  import réel (2 importés, 0 ignoré, 0 erreur, source `affine`).
- **Palette Ctrl+K** : ouverture, champ de recherche focalisé, recherche
  « affine » (2 résultats groupés Commandes et Compétences), navigation clavier
  vers Compétences et options ; recherche « Documents » (2 résultats groupés
  Navigation et Réglages) puis navigation clavier vers Documents et OCR ;
  recherche du document indexé `rapport-lunaire.md` dans le groupe Documents.
- **Documents et OCR, éditeur de blocs local** : surface complète (titre,
  Nouveau/Enregistrer/Supprimer, 11 types de blocs dont Paragraphe et Encadré,
  import/export Markdown, export HTML, impression PDF), index documentaire
  construit, saisie d’un paragraphe, ajout d’un bloc Encadré, enregistrement
  scellé de 2 blocs, rechargement depuis `affine-docs.json`, import Markdown
  (4 blocs), exports Markdown et HTML interceptés
  (`Note-importée-AFFiNE.md` et `.html`), appel d’impression PDF puis
  suppression du document.
- **Résultat** : 17 vérifications sur 17, 0 erreur, 0 erreur console.

## POC BlockSuite 0.22.4 : mesures et verdict

Vérification reproductible : `npm run build && node scripts/verify-blocksuite-poc.cjs`
(fenêtre Electron réelle, CSP de production via `applyResponseSecurity`,
rapport JSON sur stdout, code de sortie 0 si le POC est valide).

| Mesure | Résultat |
|---|---|
| Chunk initial JS `index-*.js` | 837 188 octets, 210 533 octets gzip (stable : +0,5 ko gzip environ par rapport à avant le POC). |
| Chunk initial CSS `index-*.css` | 55 749 octets, 10 403 octets gzip. |
| Chunk POC JS `BlockSuiteEditorPoc-*.js` | **5 722 560 octets, 1 361 658 octets gzip** (5,72 Mo / 1,36 Mo). |
| Chunk POC CSS `BlockSuiteEditorPoc-*.css` | 95 620 octets, 12 597 octets gzip. |
| Chargement paresseux | `chunkBeforeOpen: false`, `chunkLoaded: true` : le JS et le CSS du POC ne sont demandés qu’après le clic sur « Ouvrir le POC BlockSuite ». |
| CSP | 0 violation sur les modes Page, Edgeless et Data View ; `connect-src 'none'` respecté, aucun appel réseau. |
| Accessibilité axe-core 4.10.3 (WCAG 2 A/AA, 2.1 A/AA) | 0 violation sur Page (13 règles passées), Edgeless (14) et Data View (16). Restent en `incomplete` : `aria-prohibited-attr` et `color-contrast` (revue manuelle). |
| Édition Page | Paragraphe éditable, texte saisi visible dans le document. |
| Whiteboard Edgeless | `affine-edgeless-root` + canvas `affine-surface`, note déplacée par glisser (left 48 → 116, top 32 → 64), bloc forme dessiné sur la surface. |
| Data View interactive | Tableau `affine:database` avec colonnes Statut et Priorité, 3 lignes initiales ; clic sur « New Record » crée une 4e ligne (`rowsBefore: 3`, `rowsAfter: 4`). |
| Journal d’exécution | Aucune erreur `pageerror` ni `console.error` pendant la vérification. |

Points techniques du POC :

- Le plugin Vite `blocksuitePocPlugin()` résout les exports `@blocksuite/*` vers
  les fichiers `dist/*.js` (les sources TS publiées ne sont pas exécutables
  telles quelles), abaisse les champs `accessor` avec esbuild et remplace trois
  modules CSS vanilla-extract de notes Edgeless par des classes locales
  (`blocksuite-poc.css`).
- `package.json` force via `overrides` les versions corrigées des dépendances
  transitives de BlockSuite (`zod` 4.6.7, `minimatch` 11.0.20, `katex` 0.18.11,
  `css-what` 8.1.0, `vitest` 5.1.2) pour que `npm audit --audit-level=moderate`
  ne signale aucune vulnérabilité. Zod 4 utilise `.input()`/`.output()` ; le
  plugin Vite fournit un shim `zod` aux modules BlockSuite pour conserver
  `.args()`/`.returns()` et activer `jitless: true` (CSP stricte sans `eval`).
- Les extensions sont sélectionnées manuellement (Page, Edgeless, Data View,
  Latex/Liens/Références/Notes de bas de page inline) pour éviter les 306 chunks
  Shiki et les 6,76 Mo du bloc Code ; le chunk POC reste néanmoins très gros.
- Le POC ajoute de petits compléments d’accessibilité sur les widgets BlockSuite
  rendus (libellés `aria-label` des boutons d’outils, du zoom et des poignées,
  nom des poignées de redimensionnement, `aria-label` des poignées de colonnes)
  car `@blocksuite/affine@0.22.4` en manque à l’origine. Ces compléments sont
  propres au POC et devront être revus avant toute généralisation.
- Les types TypeScript locaux sont mappés via `tsconfig.app.json` vers
  `src/types/blocksuite-poc.d.ts` ; le build Vite charge les vrais modules
  BlockSuite.

**Verdict : le POC est validé comme démonstrateur isolé et optionnel** (Page
éditable, whiteboard Edgeless déplaçable, Data View interactive, 0 violation
CSP, 0 violation axe-core sérieuse/critique sur les trois modes). Il n’est pas
généralisé : le coût du chunk (1,36 Mo gzip chargé à la demande), l’écart de
version npm `0.22.4` vs AFFiNE `0.27.5` et les compléments d’accessibilité
imposent de garder l’éditeur local scellé comme éditeur par défaut. Aucun
stockage, outil agent, onglet ou scénario n’a été ajouté.

## Invariants conservés

- Toujours **62 outils agent**, **12 onglets** et **21 scénarios par défaut**.
- Aucun nouvel outil agent, aucun nouvel onglet, aucun scénario ajouté.
- Les cinq fichiers protégés de l’auto-évolution ne sont pas modifiés :
  `electron/core-evolution.cjs`, `electron/evolution.cjs`,
  `electron/evolution-settings.cjs`, `electron/evolution-effects.cjs`,
  `electron/evolution-signals.cjs`.
- Tous les canaux IPC passent par `electron/preload.cjs` et `src/lib/ipc.ts`.
- Les fichiers source restent sous 1000 lignes.
- Aucun appel réseau supplémentaire, aucune télémétrie, aucun envoi de document
  à un service d’embeddings.

## Limites

- Le POC BlockSuite réel n’est pas branché sur un stockage : il reste en
  mémoire et séparé de l’éditeur local scellé, qui conserve
  l’enregistrement dans `affine-docs.json`.
- Le paquet npm `@blocksuite/affine@0.22.4` pèse 1,36 Mo gzip dans son chunk
  paresseux et nécessite des contournements de build et d’accessibilité ; une
  intégration générale demanderait une version alignée sur AFFiNE, une revue
  de licence et une réduction du bundle.
- Un tableau Markdown ou un plan Mermaid/SVG n’est pas un canevas interactif.
- La connexion MCP à un AFFiNE auto-hébergé exigerait un transport HTTP, une
  liste blanche et des identifiants dédiés ; elle reste hors périmètre.
