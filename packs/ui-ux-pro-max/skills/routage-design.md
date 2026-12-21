---
name: routage-design
title: Router une demande de design
description: Routage des demandes design vers les compétences adaptées, avec checklists reprises du skill parapluie design. Sans générateur IA ni script.
tags: design, routage, checklist, coordination
related: ui-ux-pro-max, brand, design-system, ui-styling, slides, banner-design
---

# Router une demande de design

## Rôle

Orienter une demande de design vers la bonne compétence, poser le bon brief et vérifier la livraison. Cette compétence reprend uniquement le routage et quelques checklists du skill parapluie `design` source. Elle ne reprend pas ses générateurs d’images, ses scripts, ses clés API ni ses services externes.

## Table de routage

| Demande | Compétence ou commande | Livrable attendu |
| --- | --- | --- |
| Choisir un style, une palette, une typo, un graphique, un mouvement, éviter des anti-patterns | `ui-ux-pro-max` + fiches de données | Direction argumentée et tokens avant le markup. |
| Planifier un système de design avant de coder | `/design-plan` | Plan court : cadre, direction, tokens, typo, espacement, composants, anti-patterns, vérification. |
| Auditer une interface existante | `/design-review` | Constats priorisés avec preuves et limites. |
| Identité de marque, voix, messaging, charte, cohérence | `brand` | Cadre de marque, messages, règles visuelles, checklist. |
| Tokens à trois couches, specs de composants, handoff | `design-system` | Architecture primitive → sémantique → composant, starter JSON, specs. |
| Interface accessible, thème, responsive, composants Tailwind ou shadcn | `ui-styling` | Guides et règles de mise en œuvre conformes au projet. |
| Présentation HTML, structure de deck, copywriting | `slides` | Stratégie, plan de diapositives, layouts, contenu, squelette HTML/CSS. |
| Bannière sociale, publicitaire, web ou imprimée | `banner-design` | Direction artistique, message, tailles, composition, contrôle. |
| Logo : brief, règles d’usage, variantes | `brand` + `routage-design` | Brief de logo et règles d’usage ; aucun logo bitmap généré ici. |
| Programme d’identité complet (papeterie, signalétique, véhicules, vêtements) | `brand` + `routage-design` | Checklist et spécifications Markdown ; pas de rendu IA. |
| Icônes | `donnees-composants` + `routage-design` | Noms, rôles sémantiques, règles SVG ; pas de générateur. |
| Photos sociales | `banner-design` + `brand` | Tailles, cadrage, zones sûres, règles de marque ; assets locaux seulement. |
| Stack technique précise (React, Flutter, SwiftUI, etc.) | `ui-ux-pro-max` + `donnees-stacks-web` ou `donnees-stacks-app` | Règles de la stack, vérifiées dans le code du projet. |
| Provenance ou limites des données | `provenance-donnees` | Volumes, fraîcheur, exclusions. |

## Demande de logo : brief minimal

Recueillir : nom exact, activité, audience, personnalité (3 à 4 traits), style souhaité, couleurs existantes, type de marque (symbole, wordmark, combiné), supports prioritaires, contraintes (monochrome, petit format, fond clair/sombre), éléments à éviter. Produire un brief et des orientations typographiques décrites. Si un logo existe, documenter ses variantes et ses règles d’usage. Ne pas inventer un logo définitif ni un fichier binaire sans demande et sans outil adapté.

## Programme d’identité : checklist

Pour une demande de charte complète, lister les livrables pertinents avant de commencer : logo et variantes, palette par rôles, typographie, papeterie, en-tête et signature, publications sociales, signalétique, vêtements, véhicules, présentation. Indiquer clairement ceux qui restent à produire. Les supports décrits restent des spécifications Markdown ou des maquettes HTML/CSS ; aucune image n’est générée par un service externe dans ce pack.

## Icônes : règles

- Définir la sémantique avant la forme (action, état, objet).
- Choisir un style unique (trait ou remplissage, épaisseur, terminaisons, grille).
- Prévoir des tailles nettes : 16, 24, 32, 48 px ; conserver des formes simples aux petites tailles.
- Nom accessible pour les boutons icône ; icône décorative masquée aux technologies d’assistance.
- Utiliser des SVG locaux ou les icônes déjà présentes dans le projet ; jamais des emoji comme icônes structurelles.
- Vérifier les licences des bibliothèques externes ; aucun catalogue d’icônes n’est embarqué.

## Photos sociales : règles

Préférer les assets locaux fournis par l’utilisateur. Sinon, proposer une composition typographique et graphique en HTML/CSS/SVG. Ne pas appeler Pexels, Unsplash ou un générateur d’images. Pour les ratios, utiliser les tailles de `banner-design` : carré 1080 × 1080, story 1080 × 1920, paysage 1200 × 630, etc. Garder le sujet dans la zone sûre et vérifier le contraste du texte.

## Checklists transverses

### Avant de commencer

- Objectif, audience, plateforme, format et contraintes sont notés.
- Les hypothèses sont explicites.
- Les assets existants, la charte et la stack du projet ont été inspectés.
- Le périmètre exclut clairement ce qui n’est pas demandé (installation, génération d’images, modification de fichiers sensibles).

### Avant de livrer

- La hiérarchie est claire : un objectif principal, un CTA dominant.
- Les contrastes, tailles tactiles, focus et états sont contrôlés.
- Le rendu responsive est prévu ou vérifié.
- Aucun texte factice ni placeholder oublié.
- Aucune ressource distante, aucun script, aucune dépendance ajoutée sans accord.
- Les preuves de vérification sont nommées ; ce qui n’a pas été testé est signalé.

## Limites et refus

Ne pas router vers un générateur de logos, de programmes d’identité, d’icônes ou de photos par IA depuis ce pack. Ne pas exécuter de scripts, ne pas demander de clé API, ne pas installer de composants. Si la demande sort du périmètre Markdown et outils NEXUS existants, le dire et proposer la partie réalisable (brief, spécification, HTML/CSS, plan de vérification).
