---
name: provenance-donnees
title: Provenance et limites des données
description: Volumes, provenance, fraîcheur, contrats de données et exclusions du pack UI UX Pro Max adapté pour NEXUS-01.
tags: donnees, ui-ux-pro-max, provenance-donnees
related: ui-ux-pro-max
---

# Provenance et limites des données

Source : dépôt UI UX Pro Max, version 2.15.0, instantané de données vérifié le 2026-11-26.

## Volumes du catalogue

| Donnée | Volume |
| --- | --- |
| Styles | 89 au total : 51 actifs, 29 supplémentaires, 9 dépréciés ; 80 interrogeables à la source. |
| Types de produits | 194 |
| Palettes | 194 |
| Profils de raisonnement | 194 |
| Associations de polices | 74 |
| Polices Google référencées à la source (non embarquées) | 1934 |
| Icônes curatées | 105 |
| Icônes Phosphor amont (non embarquées) | 1512 |
| Règles UX | 141 |
| Presets de mouvement | 20 |
| Types de graphiques | 25 |
| Stacks | 23 stacks et 1346 règles. |

## Politique de fraîcheur et de provenance

- Instantané de provenance généré le 2026-08-13T00:00:00Z.
- 58 enregistrements de provenance : 16 dataset-contract, 33 reasoning, 7 style, 2 catalog-snapshot.
- Politique de fraîcheur : vérification manuelle tous les 365 jours, revue nécessaire après 90 jours.
- Certains profils ou règles portent un statut de revue ou une confiance indicative ; ce ne sont pas des preuves mesurées.
- Les couleurs des palettes et les notes d’accessibilité sont des indications : mesurer le contraste réel dans l’interface produite.
- Les styles dépréciés et les statuts supplémentaires sont conservés pour la traçabilité ; ne pas les promouvoir sans vérification.
- Les fiches volumineuses s’interrogent avec l’outil `skill_read` et son paramètre optionnel `query` : recherche BM25 en lecture seule, sans index persisté ni nouvel outil ; la réponse est limitée à 8 lignes.

## Contrats de données

- form-error-handling-behavior (ux-guidelines.csv) : No 35 and 131-141; Category, Issue, Platform, Description, Do, Don't, code-example, and Severity fields
- map-ux-guidelines (ux-guidelines.csv) : No 121-130; Category, Issue, Platform, Description, Do, Don't, code-example, and Severity fields
- map-geographic-chart-guidance (charts.csv) : No 6; When NOT to Use and Color Guidance fields
- ime-composition-enter (ux-guidelines.csv) : No 120; Issue, Platform, Description, Do, Don't, code-example, and Severity fields
- core-colors-accessibility (colors.csv) : No 1-192; contrast-threshold wording in Notes only
- core-charts-accessibility (charts.csv) : No 1-25; Color Guidance, Accessibility Notes, and A11y Fallback fields
- core-landing-accessibility (landing.csv) : No 1, 2, 9, 15, 21, 22, 24, 25, 29, and 33; Color Strategy and Conversion Optimization accessibility text
- core-wcag-22-guidance (ux-guidelines.csv) : No 100-107; Issue, Description, Do, Don't, and code-example fields
- core-typography-imports (typography.csv) : No 20, 39, 59, 63, 66-68, 70, and 71; named families, Google Fonts URL, CSS Import, Tailwind Config, and stated weight/style availability
- core-icon-semantics (icons.csv) : No 1-105; Allowed Contexts and contextual accessibility guidance in Usage; No 105 library/import examples
- core-motion-accessibility (motion.csv) : No 1-20; GSAP API identifiers in GSAP Snippet/Framework Notes and reduced-motion handling in Framework Notes
- core-native-input (app-interface.csv) : No 6, 31, and 32; Description, Do, Don't, and code-example fields
- core-react-effects (react-performance.csv) : No 43-44; Description, Do, Don't, and code-example fields
- core-form-validation-errors (ux-guidelines.csv) : No 55 and 109; Description, Do, Don't, and code-example fields
- core-text-layout-resilience (ux-guidelines.csv) : No 8, 14, 19, 78, and 110-119; Issue, Platform, Description, Do, Don't, code-example, and Severity fields
- html-tailwind-text-layout-resilience (stacks/html-tailwind.csv) : No 57-59; Guideline, Description, Do, Don't, Code Good, Code Bad, Docs URL, Applies To, Status, and Verified At fields

## Éléments exclus du pack

- Scripts Python et Node du dépôt source : recherche BM25, générateur de système de design, aperçu, validations, synchronisation de tokens, installation de composants et génération d’images.
- Catalogues lourds de polices Google, licences de polices et catalogue amont Phosphor ; polices TTF/OFL ; images, captures et assets binaires.
- Services externes, clés API, générateurs d’images, Pexels, Unsplash, Chart.js par CDN, CLI, tests, intégration continue, galerie et exemples.
- Le skill parapluie design du dépôt source n’est pas importé tel quel : seuls son routage et ses checklists sont repris dans la compétence routage-design.

## Licence

Le dépôt source est distribué sous licence MIT, Copyright (c) 2024 Next Level Builder. Les données et textes de ce pack sont adaptés et condensés pour NEXUS-01. Les marques, polices, icônes et services tiers cités gardent leurs licences propres et ne sont pas embarqués.
