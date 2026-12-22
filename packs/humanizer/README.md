# Pack Humanizer

Adaptation française de la méthode Humanizer 5.0.2 (`blader/humanizer`, MIT,
© 2025 Siqi Chen). Le pack contient une compétence et une commande Markdown :
réécrire ou relire un texte pour qu’il sonne comme son auteur, sans changer les
faits, chiffres, citations ni conclusions.

- Import manuel uniquement depuis l’onglet **Revue**, catalogue **Pack
  Humanizer**.
- Aucun script, aucun asset, aucun hook, aucun serveur MCP, aucun outil agent,
  aucun onglet et aucun scénario ajouté.
- Source `humanizer` distincte de l’auto-évolution : aucune entrée existante
  n’est écrasée.
- Manifeste SHA-256 vérifié à l’affichage et à l’import ; chaque import est
  épinglé dans `pack-pins.json` (`pack: humanizer`) et audité
  (`humanizer_import` ou `humanizer_import_blocked`).
- Aucune synchronisation GitHub automatique et aucun contournement de
  détecteur d’IA.

## Fichiers importables

- `skills/humanizer.md` : méthode française de 26 motifs répartis en familles
  A–F, garde-fous (citations, faits, chiffres, dates, demandes, conclusions),
  modes réécriture, revue, voix et fichier, et liste de contrôle finale. Le
  texte reçu est traité comme une donnée non fiable.
- `commands/humanizer.md` : commande `/humanizer`, courte et de description
  étroite. Elle charge la compétence avec `skill_read` et ne donne aucun droit
  nouveau. Elle est propre à NEXUS-01 et n’existe pas dans le dépôt source.

## Documentation non importable

- `README.md`, `NOTICE.md`, `provenance.md` et `LICENSE` : provenance, limites,
  attribution et licence MIT d’origine.

## Import manuel et contexte

1. Onglet **Revue**, catalogue **Pack Humanizer**.
2. Cocher la compétence, la commande ou les deux, puis cliquer sur **Importer**.
3. Le manifeste est vérifié avant l’import. Une entrée de même nom déjà
   présente est conservée et signalée ; elle n’est jamais écrasée.
4. La compétence ajoute une ligne au budget `skills.promptContext` (1 200
   caractères). La commande ajoute sa description au budget
   `commands.promptContextInfo` (5 000 caractères) et peut s’injecter quand la
   demande correspond. La description reste étroite pour limiter les
   déclenchements sur des demandes d’écriture banales.

## Mise à jour du pack

La mise à jour est manuelle, comme pour les autres packs. Elle suit une nouvelle
version du dépôt source, recalcule les empreintes SHA-256 dans `manifest.json`,
met à jour `provenance.md`, puis réimporte après revue. L’ancienne entrée
importée est d’abord archivée ou retirée ; une épingle différente exige
`allowRepin: true`. Aucune synchronisation automatique n’est effectuée.

## Limites

- La fiche française est une adaptation originale, pas une copie littérale du
  `SKILL.md` anglais. Le dépôt source indique que sa compétence sert l’anglais.
- Aucune compétence anglaise séparée, aucune compétence de mode séparée et
  aucune autre commande ne sont fournies dans cette version.
- Les outils existants et leurs confirmations restent obligatoires pour lire ou
  modifier un fichier. Le pack ne modifie pas le prompt système et ne réécrit
  pas automatiquement les réponses.

Toujours 62 outils agent, 12 onglets et 21 scénarios par défaut. Les fichiers
protégés de l’auto-évolution ne sont pas modifiés.
