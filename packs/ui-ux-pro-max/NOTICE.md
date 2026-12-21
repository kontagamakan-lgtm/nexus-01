# Notice du pack UI UX Pro Max adapté

Ce pack adapte des compétences, commandes et données du dépôt
`nextlevelbuilder/ui-ux-pro-max-skill` (https://github.com/nextlevelbuilder/ui-ux-pro-max-skill),
version 2.15.0, commit `1be577ad6aba2a030a6b3e6410c3d451bef5ab86`,
Copyright (c) 2024 Next Level Builder, distribué sous licence MIT.

Les contenus ont été réécrits et condensés en français pour NEXUS-01. Le pack contient
uniquement du Markdown, son manifeste et sa licence ; aucune URL n’est présente dans
les compétences et commandes importables.

## Adaptations

- Sept compétences : `ui-ux-pro-max`, `brand`, `design-system`, `ui-styling`, `slides`,
  `banner-design` et `routage-design`.
- Deux commandes réécrites : `/design-plan` et `/design-review`.
- Neuf fiches de données distillées depuis les CSV source vérifiés le 2026-11-26 :
  styles (89), produits et raisonnement (194), palettes (194), typographie (74),
  règles UX et performance (217), composants et médias (184), stacks web, stacks
  applicatives (23 stacks, 1 346 règles dont 1 275 actives) et provenance.
- Les liens externes, les blocs de commandes, les exemples de code exécutable, les
  scripts Python et Node, les générateurs d’images et les services externes ont été
  retirés.
- Les commandes utilisent les compétences et les outils NEXUS existants ; aucun nouvel
  outil n’est ajouté.
- Le skill parapluie `design` du dépôt source n’est pas importé tel quel. Seuls son
  routage et quelques checklists sont repris dans `routage-design`.

## Éléments écartés

- Scripts Python : `search.py`, `core.py`, `reasoning_contract.py`, `design_system.py`,
  `preview.py`, validations et recherche de slides.
- Scripts Node et automatisations : synchronisation de tokens, installation de
  composants, configuration Tailwind, récupération Pexels ou Unsplash.
- Scripts de génération d’images par services externes (Gemini, Atlas Cloud, MuAPI,
  UberLLM), clés API et consignes de réparation de scripts.
- Catalogues lourds : `google-fonts.csv`, licences de polices,
  `phosphor-icons-upstream.json`, polices TTF/OFL, images et assets binaires.
- Chart.js par CDN, images distantes, CLI, tests, intégration continue, galerie,
  aperçu et captures d’écran du dépôt source.

Les polices, icônes, marques et services tiers cités conservent leurs licences
propres ; aucun de leurs fichiers n’est embarqué. La licence du dépôt adapté est dans
`LICENSE` (MIT).
