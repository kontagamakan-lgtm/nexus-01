---
name: ui-styling
title: Styles d’interface accessibles
description: Guides d’interface pour Tailwind, shadcn/ui, thèmes, responsive et composants accessibles. Aucun script, aucune installation et aucune police embarquée.
tags: design, ui, tailwind, shadcn, accessibilite
related: ui-ux-pro-max, design-system, donnees-ux
---

# Styles d’interface accessibles

## Rôle

Fournir des repères pratiques d’interface pour concevoir et vérifier des composants web accessibles et cohérents. Cette compétence condense les 7 guides du skill `ui-styling` source : Tailwind, shadcn/ui, thèmes, responsive, canvas de design, accessibilité et composants. Sont exclus : installation et génération de configuration, scripts d’ajout de composants et polices TTF.

Règle préalable : inspecter le projet. S’il utilise déjà une bibliothèque, des composants ou des conventions CSS, les suivre. Ne pas introduire Tailwind ou shadcn/ui sans demande explicite. Ne lancer aucune commande d’installation ou de génération.

## 1. Tailwind et styles utilitaires

- Utiliser les tokens du projet en priorité : couleurs sémantiques, espacements, rayons et typographie.
- Mobile d’abord : styles de base pour petit écran, puis points de rupture montants.
- Limiter les valeurs arbitraires (`[...]`) ; une valeur répétée doit devenir un token.
- Éviter les classes dynamiques construites par concaténation ; préférer des variantes complètes et lisibles.
- Regrouper les styles répétés dans un composant ou une variante, pas dans une duplication incontrôlée.
- Ne pas surcharger un élément avec des dizaines d’utilitaires contradictoires ; extraire un composant quand le style a un sens métier.
- Vérifier les états `focus-visible`, `disabled`, `aria-invalid` et la réduction du mouvement.

## 2. shadcn/ui et composants copiés

shadcn/ui est une collection de composants que l’on possède dans son code, souvent construits sur des primitives accessibles (Radix ou équivalent). Dans NEXUS, le code présent fait foi : ne pas installer ni régénérer des composants.

Repères d’usage :

- Boutons : un seul bouton primaire par groupe ; variantes secondaire, discrète et destructive cohérentes.
- Champs : libellé visible, aide associée, message d’erreur lié par identifiant et annoncé.
- Dialogues et menus : focus piégé dans la modale, fermeture au clavier, retour du focus à l’élément déclencheur.
- Onglets : rôles `tablist`, `tab` et `tabpanel`, navigation par flèches.
- Notifications : texte lisible, durée suffisante, arrêt possible ; ne jamais faire reposer l’information seulement sur la couleur.
- Tableaux : en-têtes, tri explicite, résumé ou repli mobile.

## 3. Thèmes et mode sombre

Définir les couleurs par variables sémantiques et remapper ces variables pour le thème sombre. Ne pas inverser mécaniquement une image ou des couleurs. Préserver les contrastes des textes, des bordures, des focus et des états désactivés. Tester les images, les graphiques et les couleurs de statut dans les deux thèmes.

```css
:root {
  color-scheme: light;
  --surface: #ffffff;
  --text: #172033;
  --border: #d6dbe6;
  --ring: #2459d6;
}

[data-theme="dark"] {
  color-scheme: dark;
  --surface: #121826;
  --text: #e8edf7;
  --border: #34405a;
  --ring: #8ab0ff;
}
```

Le thème peut venir de la préférence système ou d’un choix utilisateur ; respecter la logique déjà présente et ne pas ajouter de stockage ou de suivi non demandé.

## 4. Responsive et mobile

- Vérifier à 320 px, 768 px et une largeur bureau courante ; penser aussi aux textes zoomés.
- Empiler les contenus quand la largeur manque ; ne pas réduire le texte sous 14 px pour faire tenir une interface.
- Garder des cibles tactiles d’au moins 44 px, espacées entre elles.
- Utiliser des grilles fluides et des largeurs maximales de lecture plutôt qu’un positionnement fixe.
- Gérer les libellés longs, les traductions, les nombres et les états vides sans débordement.
- Respecter les zones sûres des appareils mobiles et les barres d’action en bas d’écran.
- Éviter le défilement horizontal non intentionnel et les tableaux qui débordent sans solution.

## 5. Canvas de design et hiérarchie

Avant de coder, poser sur un « canvas » textuel : objectif de l’écran, hiérarchie des informations, premier regard, action principale, contenu secondaire, ton visuel. Choisir une palette de 4 à 6 rôles, une échelle typographique courte, une grille et un effet signature maximum. Un canvas réussi rend le markup évident et évite d’empiler les styles au hasard.

## 6. Accessibilité web

- **Perception** : contraste 4,5:1 pour le texte normal, 3:1 pour le grand texte (au moins 24 px ou 18,66 px en gras) et les composants ; alternatives textuelles pour les images informatives.
- **Clavier** : tout contrôle est atteignable et actionnable sans souris ; ordre logique ; focus visible ; pas de piège de focus involontaire.
- **Sémantique** : utiliser les éléments natifs avant les rôles ARIA ; un titre de page clair ; une structure de titres hiérarchisée ; liens significatifs.
- **Formulaires** : libellés persistants, instructions avant l’erreur, erreurs précises, identification des champs obligatoires sans dépendre de la couleur.
- **Mouvement** : respecter `prefers-reduced-motion` ; éviter les clignotements et les mouvements automatiques longs.
- **Zoom et texte** : l’interface reste utilisable avec un zoom de 200 % et un espacement de texte augmenté.
- **Langue et lecture** : attributs de langue corrects, textes concis, abréviations expliquées.

## 7. Composants : attentes minimales

| Composant | Attentes clés |
| --- | --- |
| Bouton | Type explicite, libellé action, état de chargement non cliquable, focus visible, variante destructive confirmée si irréversible. |
| Champ et zone de texte | Libellé, aide, erreur, type adapté, autocomplétion locale si pertinent, pas de placeholder seul. |
| Liste déroulante | Valeur lisible, navigation clavier, option vide claire si nécessaire. |
| Case, radio, interrupteur | Libellé cliquable, état annoncé, groupement logique ; l’interrupteur ne remplace pas une case pour un consentement. |
| Modale | Titre, description, focus initial et retour, fermeture Échap, défilement maîtrisé. |
| Onglets | Un onglet sélectionné, contenu associé, navigation par flèches. |
| Tableau | En-têtes, alignement, tri compréhensible, repli mobile et résumé si nécessaire. |
| Alerte et notification | Ton adapté, message actionnable, pas seulement une icône colorée, fermeture possible si non critique. |

## 8. Anti-patterns

Ne pas supprimer les contours de focus, ne pas utiliser `div` cliquable à la place d’un bouton, ne pas masquer du contenu avec `display: none` s’il doit rester accessible, ne pas mettre un `aria-label` différent du texte visible sans raison, ne pas animer des propriétés coûteuses pour un simple retour visuel, ne pas ajouter de bibliothèque ou de police pour reproduire un exemple.

## 9. Limites

Ces guides ne fournissent ni installation, ni script d’ajout de composants, ni script de génération de configuration Tailwind, ni fichiers de polices. Les exemples sont génériques : la cohérence avec le design system et les composants existants du projet prime.
