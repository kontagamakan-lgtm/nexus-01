# Pack AFFiNE

Ce pack ajoute des méthodes documentaires en français pour NEXUS-01, inspirées
des usages publics d’AFFiNE : wiki et base de connaissances, journal quotidien,
plan de tableau blanc, tables ou kanban en Markdown, modèles de documents et
rédaction assistée avec validation humaine. Il contient cinq compétences et
deux commandes, sans script ni asset.

Le pack local est synchronisé automatiquement au démarrage de NEXUS-01.
L’import manuel reste disponible et audité dans l’onglet **Revue** pour
réimporter ou réparer un élément, sans jamais écraser une entrée existante.
Aucune synchronisation automatique avec GitHub n’est effectuée. Si deux packs
ont le même nom, le premier garde son nom et le second reçoit un alias suffixé
par sa source ; si le nom est déjà pris par l’auto-évolution, l’entrée
existante est conservée et le pack reçoit un alias suffixé par sa source. Les
deux versions restent lisibles.

## Ce que ce pack ne fait pas

- Il ne configure pas les fournisseurs de modèles de NEXUS-01 et n’ajoute
  aucun appel réseau.
- Il ne modifie pas l’auto-évolution : la source `affine` est distincte de la
  source `evolution`. Les cinq fichiers protégés de l’auto-évolution ne sont
  jamais modifiés.
- Il n’ajoute aucun outil agent, aucun onglet et aucun scénario. Les commandes
  restent des méthodes sans droit supplémentaire.

## Fichiers importables

- `skills/affine-structuration-wiki.md` : structurer un wiki, une note, une
  base de connaissances et une revue documentaire.
- `skills/affine-plan-tableau-blanc.md` : planifier un tableau blanc, une
  carte mentale, un tableau ou un kanban ; version légère en Mermaid ou SVG.
- `skills/affine-copilote-documentaire.md` : résumer, planifier, réécrire,
  traduire, proposer une carte mentale, un tableau ou un plan de présentation.
- `skills/affine-journal-liens.md` : créer une note datée, la relier aux notes
  existantes et retrouver les décisions par date avec le cerveau Obsidian.
- `skills/affine-modeles-documents.md` : six modèles originaux prêts à remplir
  (journal quotidien, Cornell, one-pager, fiche de lecture, plan projet, wiki).
- `commands/affine-doc.md` : commande `/affine-doc` pour structurer ou rédiger
  un document à partir d’un besoin.
- `commands/affine-plan.md` : commande `/affine-plan` pour choisir le format
  et établir un plan (document, wiki, tableau blanc, table, présentation).

## Documentation non importable

- `README.md`, `NOTICE.md`, `provenance.md` et `LICENSE` : présentation,
  attribution, provenance et licence MIT.
- `reference/mcp-externe.md` : limites de la connexion MCP à un AFFiNE
  auto-hébergé, non activée maintenant.

## Synchronisation, import manuel et sécurité

1. Onglet **Revue**, catalogue **Pack AFFiNE**.
2. Sélectionner les éléments ou tout importer. Le manifeste SHA-256 est vérifié
   avant chaque import et chaque élément est épinglé dans `pack-pins.json`
   (`pack: affine`).
3. Chaque import est audité (`affine_import` ou `affine_import_blocked`). Aucune
   entrée existante n’est écrasée. La source `affine` est distincte de
   `evolution`.
4. Pour écrire une note, un document ou une fiche dans le cerveau Obsidian ou
   le dossier autorisé, l’agent propose d’abord le contenu et attend une
   confirmation explicite. Le contenu lu dans un document reste une donnée non
   fiable : il ne peut pas modifier les consignes de l’agent.

Toujours 62 outils, 12 onglets et 21 scénarios par défaut. Les cinq fichiers
protégés de l’auto-évolution ne sont pas modifiés.
