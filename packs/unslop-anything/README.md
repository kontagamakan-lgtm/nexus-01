# Pack Unslop Anything

Adaptation française de la méthode `unslop-anything` 4.0.0
(`erkamyaman/unslop-anything`, MIT, © 2026 Erkam Yaman). Le pack aide à
repérer et corriger les interfaces qui semblent générées, sans dépendre de
l’apparence à la mode. Il contient 13 compétences et 6 commandes Markdown.

- Synchronisé automatiquement au démarrage de NEXUS-01 ; import manuel
  toujours disponible depuis l’onglet **Revue**, catalogue **Pack Unslop
  Anything**, pour réimporter ou réparer un élément, sans jamais écraser une
  entrée existante. En cas de doublon entre packs, le premier garde son nom et
  le second reçoit un alias suffixé par sa source ; si le nom est déjà pris par
  l’auto-évolution, l’entrée existante est conservée et le pack reçoit un
  alias suffixé par sa source. Les deux versions restent lisibles.
- Markdown seul : aucun script, aucun asset, aucun hook, aucun serveur MCP,
  aucun outil agent, aucun onglet et aucun scénario ajoutés.
- Source `unslop-anything` distincte de l’auto-évolution : aucune entrée
  existante n’est écrasée et aucun fichier d’auto-évolution n’est modifié.
- Manifeste SHA-256 vérifié à l’affichage et à l’import ; chaque import est
  épinglé dans `pack-pins.json` (`pack: unslop-anything`) et audité
  (`unslop_import` ou `unslop_import_blocked`).
- Aucune synchronisation GitHub automatique, aucun détecteur automatique et
  aucune promesse de résultat.

## Fichiers importables

- `skills/unslop-anything.md` : méthode générale, six commandes, déroulé en
  12 étapes et règles qui ne plient pas.
- `skills/unslop-tells.md` : catalogue des signes à vérifier, classés comme
  les plaintes des utilisateurs.
- `skills/unslop-traitement.md` : cas lourd, léger ou sain, direction en cinq
  lignes, ordre des passes, échelle de correction, plancher et auto-contrôle.
- `skills/unslop-rapport.md` : sévérité, preuves, notation sur 24, verdict et
  suivi des visites.
- `skills/unslop-chart.md` : fiche de contexte durable du projet, écrite
  seulement avec l’accord de l’utilisateur.
- `skills/unslop-web.md`, `skills/unslop-ios.md`, `skills/unslop-android.md`,
  `skills/unslop-stacks.md` et `skills/unslop-rtl.md` : repères par plateforme.
- `skills/unslop-performance.md` : risques soupçonnés dans le code et mesure
  réelle, sans invention.
- `skills/unslop-profils.md` : ce qui est vérifié ou sauté selon le type de
  livrable.
- `skills/unslop-styles.md` : quatre styles prêts à l’emploi (Material You, iOS
  natif, monochrome, éditorial).
- `commands/unslop-review.md`, `unslop-treat.md`, `unslop-style.md`,
  `unslop-scan.md`, `unslop-chart.md` et `unslop-followup.md` : les six
  commandes `/unslop-*`.

## Documentation non importable

`README.md`, `NOTICE.md`, `provenance.md` et `LICENSE` : usage, provenance,
limites, attribution et licence MIT d’origine.

## Synchronisation, import manuel et contexte

1. Onglet **Revue**, catalogue **Pack Unslop Anything**.
2. Cocher les éléments voulus, puis cliquer sur **Importer** ou sur **Importer
   la sélection**.
3. Le manifeste est vérifié avant l’import. Une entrée de même nom déjà
   présente est conservée et signalée ; elle n’est jamais écrasée.
4. La commande `/unslop-style` ou toute autre commande peut s’injecter quand la
   demande correspond. Les descriptions restent étroites pour limiter les
   déclenchements sur des demandes sans rapport.

## Ce qui est retiré du dépôt source

- Le détecteur Node `detect.js`, la sonde DOM `dom-probe.js`, le garde-fou
  d’édition `hook.js` et l’enregistreur `record.js` : NEXUS-01 n’embarque pas
  de script dans un pack et l’auto-évolution reste le seul mécanisme
  automatique.
- Les installateurs CLI et plugins, les workflows GitHub, la recherche, les
  tests, le code Rust, les images et les exemples de démonstration.
- Les commandes shell des guides mobiles et les identifiants de règles du
  détecteur comme filtre automatique.

## Écritures et auto-évolution

Les commandes peuvent proposer la fiche `.unslop-anything/chart.md` et les
visites `.unslop-anything/visits/`. Elles ne les écrivent qu’après accord
explicite, avec les outils existants de NEXUS-01 et leurs confirmations. Une
visite existante n’est jamais écrasée. Les fichiers de l’auto-évolution ne sont
jamais lus comme cible d’écriture ni modifiés par ce pack.

Toujours 62 outils agent, 12 onglets et 21 scénarios par défaut. Les fichiers
protégés de l’auto-évolution ne sont pas modifiés.

## Limites

- Le détecteur et la sonde amont ne sont pas exécutés : les constats sur le
  code citent un fichier et une ligne, et ce qui n’a pas été vérifié est marqué
  « non vérifié ».
- La performance n’est jamais notée sans profilage réel. Sans mesure, le
  rapport écrit « Performance non profilée ».
- Les styles ne remplacent ni la marque ni les contrôles natifs, et ne
  permettent pas de contourner le plancher d’accessibilité.
- La méthode amont s’appuie sur une étude de 5 008 684 avis d’applications
  (App Store et Google Play) résumée dans le dépôt source ; ce pack reprend
  l’ordre de priorité des plaintes sans inclure l’étude.

## Mise à jour du pack

La mise à jour du contenu depuis le dépôt source est manuelle. Choisir une
nouvelle version du dépôt source, relever son commit, comparer les guides amont
avec les fiches françaises, mettre à jour les fiches relues, `manifest.json`,
`provenance.md` et la version du pack. Archiver ou retirer l’ancienne entrée
importée, puis réimporter explicitement avec `allowRepin: true` si l’épingle
locale doit être remplacée. Le pack local est, lui, synchronisé automatiquement
au démarrage de NEXUS-01 ; aucune mise à jour automatique depuis GitHub n’est
effectuée.
