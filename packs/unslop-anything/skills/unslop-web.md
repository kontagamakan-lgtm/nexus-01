---
name: unslop-web
title: Revue anti-slop des applications et sites web
description: Règles propres au web : application contre site, plancher web (vrais contrôles, focus, zoom, alternatives, URL, mouvement réduit, formulaires), défauts web et composants natifs.
---
# Le web

Pour les applications et sites web : React, Next.js, Vue, Nuxt, Svelte, Astro,
Angular, HTML et CSS simples, Tailwind et bibliothèques comme shadcn/ui. Tout
`unslop-tells` s’applique, sauf la section 3 (site web dans un téléphone), qui
concerne le natif. Cette fiche ajoute ce qui est propre au web.

## Deux sortes de pages

Décide de quel type il s’agit, car les échecs diffèrent.

- **Une application** est un endroit où les gens travaillent : tableaux de bord,
  éditeurs, réglages, administration, boîtes de réception, commande. Juge-la
  comme une application mobile : parcours d’abord, densité adaptée à un usage
  quotidien, interface calme, le contenu porte la couleur. Une bannière de site
  vitrine dans une application est un signe.
- **Un site** persuade quelqu’un d’agir : page d’accueil, tarifs, portfolio,
  restaurant, événement. Juge-le sur la compréhension de l’offre et la découverte
  de l’action en quelques secondes, et sur sa capacité à ne pas appartenir à
  n’importe qui.

Le site marketing d’un produit et son application sont deux périmètres distincts.
Ne les relis pas ensemble.

## Le plancher web

Ces points cassent le web pour de vraies personnes. Ils sont critiques ou
visibles, quel que soit l’aspect.

- **Vrais contrôles.** Les actions sont des boutons et la navigation des liens.
  Un `div`, `span` ou autre élément non interactif avec un gestionnaire de clic
  est inaccessible au clavier et invisible pour un lecteur d’écran.
- **Focus visible.** Chaque élément interactif montre un style `:focus-visible`
  dans la palette, immédiatement. `outline: none` sans remplacement exclut les
  utilisateurs du clavier. Une feuille qui stylise le survol sans jamais styliser
  le focus ne fait pas mieux que le navigateur.
- **Le zoom reste actif.** Pas de `maximum-scale=1`, pas de `user-scalable=no`,
  pas de blocage du zoom par geste, pas de `touch-action` global qui empêche le
  pincement. Sur iOS, un champ à 16 pixels évite le zoom au focus.
- **Alternatives textuelles.** Chaque image de contenu a un texte alternatif,
  y compris les composants d’image des frameworks ; une image décorative a un
  texte alternatif vide.
- **Les URL ont un sens.** Le bouton de retour revient à la vue précédente. Les
  filtres, onglets, recherches et pages que l’on partage vivent dans l’URL.
  L’ouverture dans un nouvel onglet fonctionne.
- **Contraste** 4,5:1 pour le texte courant et 3:1 pour le grand texte et les
  icônes porteuses de sens, en clair et en sombre.
- **Mouvement réduit.** Chaque animation a un repli pour
  `prefers-reduced-motion: reduce` et le contenu reste visible sans elle. Un
  remplacement global qui cible tous les éléments et annule les durées couvre
  tout le site.
- **Visible sans scripts.** Le contenu est visible au repos. Une apparition qui
  part à opacity 0 et attend qu’un script ajoute une classe livre une page
  blanche si le script échoue ou arrive tard ; cache seulement sous une classe
  posée d’abord par le script, ou pars d’un état visible avec `@starting-style`.
- **De droite à gauche.** Les pages en arabe, persan, ourdou ou hébreu portent
  `dir` et `lang` et utilisent des côtés logiques (`ms-4`, `text-start`,
  `margin-inline-start`). Voir `unslop-rtl`.
- **Pas de défilement horizontal** à 375 pixels de large, et la mise en page
  tient à 1920 : largeur de contenu plafonnée et centrée, gouttières qui
  augmentent.
- **Formulaires** : libellés (pas de placeholder comme libellé), bon `type` et
  bon `autocomplete`, erreurs en mots à côté du champ, saisie conservée après
  une erreur.
- **Rien d’inventé.** Pas de nombre de clients, mur de logos, témoignages, notes
  ou études de cas que l’utilisateur n’a pas fournis.

## Signes web

### Écrans d’application

- Tableau de bord qui s’ouvre sur un bonjour et trois cartes de chiffres au lieu
  de la chose à faire.
- Chaque section dans une carte bordée, grille uniforme, même rayon partout.
- Cartes de chiffres avec mini-graphiques, icônes et variations colorées sans
  point de comparaison (« par rapport à quoi ? »).
- Graphiques avec un arc-en-ciel dans une seule série, barres lumineuses ou
  données d’exemple.
- Barre latérale avec une icône dans un carré teinté devant chaque entrée, ou
  hauteurs de ligne et espacements irréguliers.
- Tableaux transformés en cartes sur ordinateur, ou cartes qui auraient dû être
  un tableau.
- `transition-all`, cartes qui grossissent au survol, points et badges qui pulsent
  ou rebondissent sans fin (les squelettes de chargement sont acceptables).
- Panneaux marqués par une bande colorée épaisse sur un côté, et « Survolez une
  barre pour voir la valeur » sous un graphique.
- Fenêtres modales pour ce qui devrait être une page ou une modification en
  ligne ; messages temporaires pour des erreurs qui demandent une action.

### Sites

- Bannière centrée : pastille en petites capitales espacées (« Nouveau :
  propulsé par l’IA »), titre en dégradé ou un mot accentué, sous-titre qui le
  répète, deux boutons, forme floue derrière.
- « En savoir plus » sur chaque lien et « Design · Ingénierie · Produit » sous
  chaque titre.
- Témoignages avec avatars aléatoires, images d’exemple, faux texte.
- Bannière qui ne montre pas le produit, ou fausse fenêtre de navigateur dessinée
  à la main.
- Trois cartes de fonctions avec icône dans un carré teinté, titre de deux mots
  et une phrase, répétées à chaque section, souvent numérotées « 01 », « 02 »,
  « 03 ».
- Slogan en phrases d’un mot, rassurance sous chaque bouton, badge « Nouveau »
  qui n’expire jamais, chiffres qui comptent depuis zéro.
- Murs de logos, grilles de témoignages avec avatars de banque d’images,
  « Plus de 10 000 équipes nous font confiance », « 10 fois plus rapide ».
- Grille tarifaire avec carte « Le plus populaire » lumineuse et liste de
  fonctions identique partout.
- Bande d’inscription par courriel en bas de chaque page, quel que soit le sujet.
- Défilement détourné, parallaxe et chaque section qui apparaît en fondu au
  défilement.
- Plus de 80 mots environ sur un écran de site vitrine ; un titre de plus de deux
  lignes à 1280 pixels de large.
- Le titre, la phrase et l’action principale de la bannière ne tiennent pas tous
  dans 1280 par 800.

### Le nouveau défaut du web

Le défaut calme et généré du web est assez précis pour être nommé : Inter ou
Geist partout, neutres zinc ou ardoise, cartes `rounded-lg border shadow-sm`,
texte atténué sous chaque titre, badge sur chaque ligne, grille en deux colonnes
de style bento et mode sombre identique en gris. Les bibliothèques comme
shadcn/ui sont de bons blocs de base ; des valeurs par défaut non touchées sur
toutes les surfaces sont le signe. Demande ce qui est propre à ce produit. Si la
seule réponse est la copie, c’est le défaut.

## Briques natives pour le web

Préfère la plateforme à une imitation.

- Actions et liens : un bouton pour agir, un lien avec `href` pour naviguer.
- Dialogues : l’élément `dialog` avec `showModal()`, ou le composant accessible
  déjà présent dans le projet.
- Menus et infobulles : l’attribut `popover`, ou le composant du projet avec
  navigation par flèches.
- Divulgation : `details` et `summary`.
- Choix : `select`, groupes de boutons radio, cases à cocher ; les champs de type
  date avant un sélecteur maison.
- Changement de page : routes et liens réels ; View Transitions pour la
  continuité.
- Mise en page : grille CSS avec `minmax(0, 1fr)`, `clamp()` pour la
  typographie, requêtes de conteneur pour les composants.
- Thème : propriétés personnalisées CSS sur `:root`, `prefers-color-scheme`,
  `color-scheme`.
- Mouvement : `transform` et `opacity`, propriétés de transition nommées,
  `prefers-reduced-motion`.
- Surfaces du navigateur : `::selection`, `accent-color`, `caret-color`,
  couleurs de barre de défilement et anneaux de focus issus de la palette.

## Vérifier

- Capture les pages du périmètre à 375, 768, 1280 et 1920 pixels de large, si le
  navigateur ou l’outil de capture existant le permet. Émule le sombre et le
  mouvement réduit.
- Zoome à 200 % et vérifie que rien ne se chevauche ni ne disparaît.
- Parcours chaque page modifiée avec Tab depuis la barre d’adresse. Chaque arrêt
  est visible et dans l’ordre de lecture ; Entrée et Espace marchent ; Échap
  ferme ce qui s’est ouvert.
- Utilise le panneau d’accessibilité ou un audit du navigateur pour le contraste
  et les noms manquants. Ils trouvent un plancher, pas la qualité.
- Pour un site en ligne sans code, travaille sur une copie locale si tu peux et
  dis dans le rapport que le résultat est une refonte en code pour la personne
  qui possède le site.
- Sans navigateur disponible, dis-le sous « Non vérifié » et limite-toi au code.
