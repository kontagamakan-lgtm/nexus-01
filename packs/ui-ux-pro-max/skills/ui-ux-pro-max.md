---
name: ui-ux-pro-max
title: Méthode UI/UX Pro Max
description: Choisir style, palette, typographie, stack, graphique, mouvement et anti-patterns UX avant de coder. Méthode NEXUS sans script ni service externe.
tags: design, ux, ui, method, priorite-1
related: donnees-styles, donnees-produits, donnees-palettes, donnees-typographie, donnees-ux, donnees-composants, donnees-stacks-web, donnees-stacks-app, provenance-donnees
---

# Méthode UI/UX Pro Max

## Rôle

Utiliser cette compétence avant d’écrire du markup ou de modifier une interface : comprendre la demande, choisir une direction visuelle et comportementale, produire des tokens, puis vérifier le résultat. Elle adapte le cœur de UI UX Pro Max à NEXUS-01, sans script Python, sans recherche BM25 exécutée, sans dépendance et sans appel réseau.

Utiliser aussi cette compétence pour :

- une page, un écran, un tableau de bord, un formulaire, une navigation ou une refonte ciblée ;
- le choix d’un style, d’une palette, d’une paire typographique, d’un graphique ou d’une animation ;
- une revue rapide avant livraison ;
- une demande de stack précise (web ou application native).

Ne pas l’utiliser pour :

- générer un logo, une photo ou une bannière bitmap : router vers `brand` ou `banner-design` et utiliser les outils et assets disponibles ;
- réviser un deck : utiliser `slides` ;
- installer ou synchroniser des dépendances : ce n’est pas le rôle de cette compétence.

## Données de référence

Les fiches jointes sont des instantanés distillés de la version source 2.15.0, vérifiés le 2026-11-26 :

- `donnees-styles` : 89 styles (51 actifs, 29 supplémentaires, 9 dépréciés).
- `donnees-produits` : 194 types de produits et 194 profils de raisonnement.
- `donnees-palettes` : 194 palettes sémantiques.
- `donnees-typographie` : 74 associations de polices.
- `donnees-ux` : 141 règles UX web, 32 règles d’application et 44 règles de performance React.
- `donnees-composants` : 34 parcours de page d’accueil, 25 types de graphiques, 20 presets de mouvement et 105 icônes.
- `donnees-stacks-web` et `donnees-stacks-app` : 23 stacks, 1 346 règles dont 1 275 actives.
- `provenance-donnees` : volumes, fraîcheur, contrats de données et limites.

Lire uniquement les fiches utiles à la demande, avec l’outil de lecture des compétences `skill_read` déjà disponible dans NEXUS. Pour une fiche volumineuse, ajouter le paramètre optionnel `query` : la recherche BM25 en lecture seule renvoie les meilleures lignes (8 au maximum) au lieu du texte complet, ce qui évite la troncature de l’observation. Reformuler les mots-clés ou choisir une autre fiche si aucun résultat ne convient. Ne pas charger toutes les fiches par défaut. Si aucune entrée ne correspond exactement, le dire et retomber sur les principes généraux ci-dessous ; ne pas présenter une approximation comme un résultat de base.

## Priorités de décision

| Priorité | Ce qu’il faut vérifier | Anti-patterns fréquents |
| --- | --- | --- |
| 1. Accessibilité | Contraste 4,5:1 pour le texte normal, 3:1 pour le grand texte et les contrôles ; focus clavier visible ; noms accessibles ; navigation clavier. | Texte gris clair sur fond pastel, focus supprimé, bouton icône sans libellé, couleur seule pour porter l’état. |
| 2. Interaction et tactile | Cibles de 44 px minimum (48 px recommandé sur mobile) ; états hover, actif, désactivé, chargement, erreur ; retour immédiat. | Zone cliquable réduite au texte, hover seul sur mobile, double soumission, action sans confirmation ni annulation. |
| 3. Structure et hiérarchie | Un objectif principal par écran, un titre clair, parcours de lecture évident, états vide, chargement et erreur prévus. | Plusieurs CTA concurrents, cartes toutes au même poids, page sans état vide, contenu qui saute au chargement. |
| 4. Responsive et espacement | Grille fluide, contenu lisible à 320 px, marges cohérentes sur une échelle de 4 ou 8 px, zones sûres respectées. | Débordement horizontal, texte en dessous de 14 px, espacements arbitraires, sidebar qui écrase le contenu mobile. |
| 5. Typographie et couleur | Une famille de titres, une famille de texte, une échelle courte ; rôles de couleur sémantiques ; contraste mesuré. | Plus de trois familles, néon partout, dégradés sans fonction, accent utilisé pour plusieurs sens différents. |
| 6. Mouvement | Durée courte (environ 120 à 250 ms pour une micro-interaction), easing cohérent, transform/opacity, respect de `prefers-reduced-motion`. | Animation qui bloque l’action, parallaxe lourde, clignotement, animation d’attente sans fin, mouvement imposé. |
| 7. Formulaires | Libellés visibles, aide avant erreur, validation au bon moment, messages précis, conservation des saisies. | Placeholder comme seul libellé, erreur seulement en rouge, validation à chaque frappe, perte de données. |
| 8. Données et graphiques | Graphique adapté à la question, légende, unités, repli tableau ou texte, pas de graphique décoratif. | Camembert avec trop de parts, axe tronqué trompeur, double axe non expliqué, données sans résumé accessible. |
| 9. Performance | Images dimensionnées, chargement progressif, pas de bibliothèque ajoutée sans nécessité, éviter les décalages de mise en page. | Police distante non demandée, animation coûteuse, composant lourd pour un besoin simple, script tiers. |
| 10. Cohérence et contenu | Ton constant, libellés orientés action, conventions du projet respectées, états et cas limites traités. | Lorem ipsum livré, mélange français/anglais, styles existants contredits, faux boutons morts. |

## Déroulé de travail

1. **Cadrer.** Reformuler l’objectif, l’audience, la plateforme, la stack réelle, les contraintes (accessibilité, marque, existant) et les critères de réussite. Signaler les hypothèses.
2. **Identifier la stack.** Chercher les fichiers de configuration et les composants existants avant de proposer une approche. Ne jamais imposer Tailwind, shadcn/ui ou une bibliothèque si le projet ne les utilise pas.
3. **Consulter les fiches.** Lire les fiches pertinentes : produit et style d’abord, puis palette, typographie, règles UX et stack. Pour un graphique ou une animation, lire `donnees-composants`.
4. **Choisir une direction.** Retenir un style dominant et au maximum deux accents secondaires. Justifier le choix par le produit, l’audience et la tâche. Écarter explicitement les styles dépréciés et les anti-patterns.
5. **Poser les tokens avant le markup.** Produire des rôles (fond, surface, texte, atténué, bordure, primaire, accent, alerte, focus), une échelle d’espacement et une échelle typographique. Utiliser `design-system` pour l’architecture à trois couches.
6. **Implémenter dans les conventions.** Réutiliser les composants et styles existants. Suivre `ui-styling` pour les composants et l’accessibilité, `brand` pour la cohérence d’identité. Ne pas ajouter de dépendance, script ou asset sans demande.
7. **Vérifier avec preuves.** Contrôler le rendu et les interactions avec les outils NEXUS existants (lecture de fichiers, navigateur ou capture quand ils sont disponibles). À défaut, le dire et limiter la conclusion à une revue statique.

## Format de sortie conseillé

Pour une planification, rendre un bloc court et actionnable :

- **Cadre** : objectif, audience, plateforme, stack, contraintes.
- **Direction** : style retenu, styles secondaires, justification, éléments écartés.
- **Palette** : rôles et valeurs, avec contraste à vérifier.
- **Typographie** : rôles titre/texte, échelle, disponibilité des polices.
- **Espacement et forme** : unité de base, rayons, ombres, bordures.
- **Composants** : composants clés, états et comportement responsive.
- **Mouvement** : durée, courbe, déclencheur, réduction du mouvement.
- **Anti-patterns à éviter** : liste courte liée au contexte.
- **Vérification** : points contrôlés et points restant à vérifier.

## Règles pro condensées

- Utiliser des icônes SVG ou les icônes du projet, jamais des emoji comme icônes structurelles. Un bouton icône garde un nom accessible.
- Prévoir tous les états utiles : normal, survol (si pointeur), actif, focus visible, désactivé, chargement, erreur, sélection, vide.
- Un focus visible ne doit pas être supprimé sans remplacement au moins aussi visible.
- Les couleurs suivent des rôles sémantiques ; ne pas coder des composants avec des valeurs hexadécimales isolées.
- Mesurer les contrastes sur les couleurs finales, en mode clair et en mode sombre.
- Préférer les transformations et l’opacité pour animer ; respecter la réduction du mouvement.
- Éviter les décalages de mise en page : réserver la place des images, titres, messages et chargements.
- Laisser le texte respirer : hauteur de ligne d’environ 1,5 pour le texte courant, largeur de lecture maîtrisée.
- Ne pas utiliser de dégradé, d’ombre ou d’effet sans intention. Un seul effet signature suffit.
- Respecter les conventions du projet et les règles de sécurité NEXUS : aucune URL, aucun script, aucune dépendance dans un livrable de design.

## Limites

Cette compétence ne lance pas les scripts du dépôt source, ne télécharge rien et ne génère pas d’images. Les fiches sont des instantanés : une valeur peut être dépassée par une décision produit ou une contrainte d’accessibilité mesurée. La décision finale revient à l’humain.
