# Notice — Pack Unslop Anything

Adaptation française originale pour NEXUS-01 de la méthode `unslop-anything`,
dépôt `erkamyaman/unslop-anything` (https://github.com/erkamyaman/unslop-anything),
version 4.0.0, commit `d1f25976876961e35de64f3be825ae4ede28a515` du
23 décembre 2026, Copyright (c) 2026 Erkam Yaman, licence MIT. Le texte de la
licence MIT d’origine est reproduit dans `LICENSE`.

Le pack contient 13 compétences et 6 commandes Markdown. Les textes sont une
adaptation française : ils ne sont pas une copie littérale du `SKILL.md` ni des
fichiers `reference/` anglais. La méthode, l’ordre des vérifications, l’échelle
de correction et le plancher d’accessibilité sont conservés ; les scripts, les
outils externes et les automatismes sont écartés.

La méthode amont crédite elle-même des travaux antérieurs : Unslop
(`heydamir/unslop`, licence CC BY 4.0) pour le tri, la direction et l’ordre des
passes, Hallmark (`Nutlope/hallmark`, licence MIT) pour le test du voisin, les
dérogations et le regard neuf, et idnd (`agnogad/i-dont-know-design`, licence
MIT) pour l’échelle de coût de correction et la liste des signes critiques
immédiats. Ces crédits sont repris ici et dans `provenance.md`.

## Éléments écartés

- `scripts/detect.js` (détecteur automatique de 57 règles, 667 782 octets),
  `scripts/dom-probe.js`, `scripts/hook.js`, `scripts/record.js` et
  `scripts/package.json`.
- `cli/install.js`, `cli/hook.js` et toute installation automatique.
- Manifestes de plugins et de marchés (`.claude-plugin/`, `.codex-plugin/`,
  `.agents/`, `plugin.json`, `action.yml`, workflows GitHub).
- `research/`, `rust/`, `test/`, `docs/` (images, exemples, galerie),
  `package.json`, `renovate.json`, `CONTRIBUTING.md`.
- Les commandes shell `adb` et `xcrun simctl`, les exemples de code exécutable
  et les identifiants de règles du détecteur comme mécanisme de filtrage.

## Limites

Le détecteur automatique n’est pas embarqué : l’audit est une lecture
assistée, pas une preuve automatique. Le pack ne mesure pas la performance, ne
lance aucun navigateur, aucun émulateur et aucun script, et ne contourne pas
les confirmations de NEXUS-01. Aucun outil agent, aucun onglet et aucun
scénario ne sont ajoutés. Le pack local est synchronisé automatiquement au
démarrage de NEXUS-01 et l’import manuel reste disponible, sans synchronisation GitHub,
avec manifeste SHA-256, épingles locales et source `unslop-anything` distincte
de l’auto-évolution. Le pack ne modifie aucun fichier de l’auto-évolution.
