# Provenance — Pack Unslop Anything

- Dépôt source : https://github.com/erkamyaman/unslop-anything
- Commit source : `d1f25976876961e35de64f3be825ae4ede28a515`, daté du
  2026-12-23T13:22:36+03:00.
- Version source : 4.0.0. Licence source : MIT, Copyright (c) 2026 Erkam Yaman.
  Texte intégral dans `LICENSE`.
- Compétence amont `skills/unslop-anything/SKILL.md` : 14 733 octets, SHA-256
  `e69a4c5576d1b259bbf4386857779c4d5a44a12920a3967e330659f3edf7af50`.
- Version du pack NEXUS-01 : 1.0.0.
- Vérification du pack : `manifest.json` contient l’empreinte SHA-256 de chaque
  fichier importable ; elle est contrôlée à l’affichage et à l’import. Les
  épingles locales sont enregistrées dans `pack-pins.json` avec
  `pack: unslop-anything`.

## Sources amont et crédits

Le dépôt amont est une compétence pour agent qui détecte et corrige les
interfaces générées : `review`, `treat`, `style`, `scan`, `chart` et
`follow-up`, avec 57 règles dans un détecteur JavaScript autonome et quatre
styles. La méthode amont crédite :

- Unslop (`heydamir/unslop`, licence CC BY 4.0) pour le tri, la direction et
  l’ordre des passes.
- Hallmark (`Nutlope/hallmark`, licence MIT) pour le test du voisin, les
  dérogations et le regard neuf.
- idnd (`agnogad/i-dont-know-design`, licence MIT) pour l’échelle de coût de
  correction et la liste des signes critiques immédiats.

## Adaptations françaises

- Les 13 compétences sont des adaptations originales en français : méthode
  générale, catalogue de signes, traitement, rapport, fiche de contexte, web,
  iOS, Android, piles multiplateformes, RTL, performance, profils et styles.
- Les 6 commandes `/unslop-review`, `/unslop-treat`, `/unslop-style`,
  `/unslop-scan`, `/unslop-chart` et `/unslop-followup` sont propres à
  NEXUS-01 ; elles chargent les compétences avec `skill_read` et ne donnent
  aucun droit nouveau. Elles n’existent pas sous cette forme dans le dépôt
  source.
- L’écriture de la fiche de contexte et des visites exige l’accord de
  l’utilisateur et passe par les outils existants avec leurs confirmations.
  Le pack n’écrit jamais dans les fichiers de l’auto-évolution.
- Le détecteur automatique, la sonde DOM et l’enregistreur sont remplacés par
  une grille de lecture et une vérification manuelles des références ; les
  affirmations non vérifiées sont marquées « non vérifié ».
- Les commandes shell `adb` et `xcrun simctl` sont retirées des guides iOS et
  Android ; seuls les points à contrôler sont conservés.

## Éléments écartés du dépôt source

- `scripts/detect.js` (667 782 octets), `scripts/dom-probe.js`,
  `scripts/hook.js`, `scripts/record.js`, `scripts/package.json`.
- `cli/install.js`, `cli/hook.js`, `action.yml`, `.github/workflows/`.
- `.claude-plugin/`, `.codex-plugin/`, `.agents/`, `plugin.json`.
- `research/`, `rust/`, `test/`, `docs/` (images, exemples et galeries),
  `package.json`, `renovate.json`, `CONTRIBUTING.md`.
- Les hooks automatiques après édition et toute synchronisation automatique.

## Mise à jour manuelle

1. Choisir une nouvelle version du dépôt source et relever son commit.
2. Comparer `SKILL.md` et `reference/` avec les fiches françaises, puis
   rapporter les changements utiles dans une adaptation relue.
3. Mettre à jour les fiches, `manifest.json` (version et empreintes SHA-256),
   `provenance.md` et la version du pack.
4. Archiver ou retirer l’ancienne entrée importée, puis réimporter
   explicitement après revue avec `allowRepin: true` si l’épingle locale doit
   être remplacée. Aucune mise à jour automatique n’est effectuée.
