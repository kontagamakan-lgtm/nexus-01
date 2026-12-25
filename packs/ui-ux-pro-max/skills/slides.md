---
name: slides
title: Présentations HTML
description: Méthode de deck : stratégies, 25 layouts, formules de copywriting et squelette HTML/CSS sans CDN ni images distantes.
tags: design, slides, presentation, copywriting, html
related: ui-ux-pro-max, banner-design, design-system
---

# Présentations HTML

## Rôle

Concevoir la structure, le contenu et la mise en page d’une présentation HTML : angle, nombre de diapositives, arc émotionnel, layouts, titres et hiérarchie visuelle. Cette compétence condense les 5 références du skill `slides` source : stratégies, layouts, copywriting, structure et modèle HTML. Sont exclus : générateur de slides, Chart.js par CDN, images distantes et scripts.

Utiliser pour préparer ou relire un deck (investisseurs, vente, démo produit, point trimestriel, conférence, atelier, étude de cas). Ne pas générer de fichier à l’insu de l’utilisateur : produire d’abord le plan et le contenu, puis le HTML/CSS seulement si la demande le prévoit.

## 1. Choisir la stratégie

| Stratégie | Diapositives | Objectif | Audience |
| --- | --- | --- | --- |
| YC Seed Deck | 10 à 12 | Lever un tour d’amorçage | Investisseurs |
| Guy Kawasaki | 10 | Pitcher en 20 minutes | Investisseurs |
| Series A | 12 à 15 | Lever un tour de série A | Fonds de croissance |
| Product Demo | 5 à 8 | Démontrer la valeur | Prospects |
| Sales Pitch | 7 à 10 | Conclure une vente | Leads qualifiés |
| Nancy Duarte Sparkline | Variable | Transformer le point de vue | Tout public |
| Problem-Solution-Benefit | 3 à 5 | Convaincre vite | Décideurs pressés |
| QBR | 10 à 15 | Faire un point trimestriel | Direction |
| Team All-Hands | 8 à 12 | Aligner l’équipe | Collaborateurs |
| Conference Talk | 15 à 25 | Partager une idée | Participants |
| Workshop | 20 à 40 | Transmettre une compétence | Apprenants |
| Case Study | 8 à 12 | Prouver la valeur | Prospects |
| Competitive Analysis | 6 à 10 | Éclairer une décision | Équipe interne |
| Board Meeting | 15 à 20 | Informer le conseil | Administrateurs |
| Webinar | 20 à 30 | Générer des contacts | Inscrits |

Structures de référence :

- **YC Seed (10)** : accroche, problème, solution, traction, marché, produit, modèle économique, équipe, finances, demande. Arc : curiosité, frustration, espoir, confiance, confiance installée, urgence.
- **Sales Pitch (9)** : accroche personnalisée, problème du prospect, coût de l’inaction, solution, preuves et études de cas, différenciateurs, prix et retour sur investissement, objections, appel à l’action et prochaines étapes.
- **Product Demo (6)** : accroche et problème, vue d’ensemble de la solution, démonstration ou captures, fonctionnalités clés, bénéfices et prix, appel à l’action.
- **Sparkline** : alterner « ce qui est » (douleur actuelle) et « ce qui pourrait être » (futur désirable), avec des ruptures vers le tiers et les deux tiers, puis une résolution.

## 2. Les 25 layouts

### 14 structures de diapositive

1. Titre et ouverture.
2. Énoncé du problème.
3. Vue d’ensemble de la solution.
4. Grille de fonctionnalités (3 à 6 cartes).
5. Tableau de bord de métriques (3 ou 4 chiffres).
6. Tableau comparatif.
7. Frise chronologique.
8. Grille d’équipe.
9. Citation ou témoignage.
10. Deux colonnes (comparaison ou contraste).
11. Grand chiffre en héros.
12. Capture produit.
13. Cartes tarifaires.
14. Conclusion avec appel à l’action.

### 5 variantes de cartes

- Icône à gauche, barre d’accent, carte métrique, carte avatar, carte tarifaire.

### 6 traitements visuels

- Lueur ou dégradé sur les titres et CTA, bordure subtile pour un problème, icône en haut des cartes de fonctionnalités, ombre sous une capture produit, mise en avant d’une offre populaire, voile sombre sur image de fond, paire contraste avant/après, logos clients en niveaux de gris.

Sélectionner un layout selon l’intention de la diapositive, pas pour varier à chaque page. Répéter un petit nombre de structures stables : le public suit mieux. Prévoir un repli mobile en une colonne et limiter le texte par diapositive.

## 3. Copywriting

Cinq formules utiles :

- **PAS** (Problème, Agitation, Solution) : pour les diapositives de problème.
- **AIDA** (Attention, Intérêt, Désir, Action) : pour les accroches et conclusions.
- **FAB** (Fonctionnalité, Avantage, Bénéfice) : pour les fonctionnalités et démonstrations.
- **Coût de l’inaction** : statu quo, perte, dégradation dans le temps.
- **Avant, Après, Pont** : situation actuelle, situation désirée, rôle de la solution.

Associer chaque type de diapositive à une intention : accroche (curiosité), problème (frustration), risque (crainte), solution (espoir), preuve (confiance), offre (confiance), action (urgence). Les titres sont des messages complets, pas des étiquettes (« Comment nous réduisons les délais de 40 % » plutôt que « Résultats »). Une idée par diapositive, une preuve par affirmation, des chiffres sourcés ou explicitement marqués comme hypothèses.

## 4. Structure HTML et CSS

Principes de gabarit :

- Un conteneur de deck en grille, une section par diapositive, format 16:9 stable et largeur maximale lisible.
- Titre de diapositive unique, contenu structuré, numéro et titre de section discrets.
- Variables CSS pour les couleurs, la typographie, les espacements et les durées d’animation.
- Animations limitées à l’apparition et aux transitions utiles ; respect de `prefers-reduced-motion`.
- Aucune image distante : utiliser des assets locaux fournis ou des formes CSS/SVG dessinées localement.
- Aucun graphique par CDN. Si un graphique est nécessaire, utiliser un SVG inline simple, une liste de chiffres ou une bibliothèque déjà présente dans le projet.
- Prévoir des styles d’impression propres (une diapositive par page) et un contraste suffisant.

Exemple de grille sans script :

```css
.deck { display: grid; gap: 24px; justify-items: center; }
.slide {
  inline-size: min(100%, 1280px);
  aspect-ratio: 16 / 9;
  padding: clamp(24px, 5vw, 64px);
  display: grid;
  align-content: center;
  gap: 24px;
  background: var(--slide-bg, #ffffff);
  color: var(--slide-fg, #111827);
}
.slide-split { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; align-items: center; }
@media (max-width: 768px) {
  .slide { aspect-ratio: auto; min-block-size: 70vh; }
  .slide-split, .slide-features, .slide-metrics { grid-template-columns: 1fr; gap: 24px; }
}
@media (prefers-reduced-motion: reduce) {
  * { animation: none !important; transition: none !important; }
}
```

La navigation clavier ou gestuelle peut venir du runtime de présentation du projet ou d’un défilement vertical natif. Ne pas embarquer de script tiers. Si un rendu navigateur ou une capture est nécessaire, utiliser les outils NEXUS existants et vérifier chaque diapositive.

## 5. Contrôle avant livraison

- La stratégie et le nombre de diapositives sont annoncés.
- Chaque diapositive porte un message clair et une seule idée principale.
- Les affirmations chiffrées ont une source ou sont marquées comme estimations.
- Les contrastes et la taille du texte sont vérifiés ; le texte reste lisible en mobile.
- Les animations sont sobres et désactivées avec `prefers-reduced-motion`.
- Aucune ressource distante, aucun CDN, aucun script tiers dans le deck livré.
- Le rendu et les limites réelles sont indiqués (ce qui a été vérifié ou seulement préparé).
