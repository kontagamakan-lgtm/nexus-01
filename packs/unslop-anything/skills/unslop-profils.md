---
name: unslop-profils
title: Choisir le profil de revue et ce qui est vérifié
description: Profils de revue (prototype, site en ligne, application web avec source, maquette, application native), ce qu’ils permettent de sauter, ce qui reste sous Non vérifié et répartition des étapes.
---
# Profils

Un profil dit ce qu’il faut vérifier ou sauter pour un type de livrable. Choisis
celui qui convient, nomme-le dans la ligne `Relu:` et liste tout ce qui est sauté
sous « Non vérifié ». Un profil réduit le travail. Il ne transforme jamais un
contrôle sauté en réussite et ne relâche jamais les règles qui ne plient pas.

Un périmètre indiqué par l’utilisateur ou la fiche (« ordinateur seulement »,
« thème clair seulement », « pas de téléphone ») réduit n’importe quel profil de
la même façon. Note-le dans la fiche, ligne Plateformes, et les dérogations sous
`Accepted`, pour que la visite suivante ne les redécide pas.

## Prototype ou maquette

Une page ou une application qui montre un design avec des données d’exemple,
souvent un seul fichier.

À faire :

- La passe de lecture du code (étape 7 de `unslop-anything`). Les signes qui
  viennent de la marque (un dégradé de marque, une pastille de légende qui n’est
  pas un état) vont sous « À demander », puis sous `Accepted` quand
  l’utilisateur est d’accord.
- Des captures aux largeurs du périmètre si un navigateur ou un outil de capture
  est disponible. Par défaut : 375, 768, 1280 et 1920 pixels de large.
- Au plus quatre captures : l’écran principal, une vue de détail, un formulaire
  ou un écran d’administration, et toute largeur où un débordement est repéré.

À sauter, et à lister sous « Non vérifié » :

- Les largeurs et thèmes hors du périmètre, et le zoom à 200 % si le remaniement
  n’est pas dans le périmètre.
- La fiche de performance. Écris `Performance: Non profilée.`
- Le contrôle des nombres inventés quand les données sont déclarées comme
  données d’exemple.
- Le regard neuf (`treat` et `style` seulement).

Ajoute ce contrôle : le défaut le plus courant d’un prototype est ses propres
notes de travail à l’écran (identifiants de questions, noms de parties prenantes,
« proposition », « à confirmer », une question là où une raison devrait être).
Lis ces textes avant de juger l’apparence. Vérifie aussi les éléments dont le
sens repose sur la couleur seule et les infobulles : le focus clavier
affiche-t-il l’infobulle, ou le texte est-il aussi dans le libellé ?

## Site en ligne

Aucune source à lire. Fais la passe complète de `unslop-anything` : quatre
largeurs, sombre, zoom 200 %, panneau d’accessibilité ou audit du navigateur, et
les signes de vérité de la section 2 de `unslop-tells`. Relis un périmètre à la
fois, comme le demande `unslop-web`. Si tu peux enregistrer une copie locale,
lis son code ; sinon dis que la revue est visuelle seulement.

## Application web avec source

Passe complète de `unslop-anything`. Utilise la lecture du code sur les dossiers
source. Les captures et mesures dans le navigateur sont facultatives : fais-les
quand tu peux, sinon marque « non vérifié ».

## Fichier de design (Figma et similaires)

Il n’y a pas de code à lancer. Saute la passe de lecture du code, le clavier, le
focus, les URL, le débordement et la performance, et dis-le sous « Non vérifié ».

Relis une capture par écran distinct, pas par état. Vérifie les signes des
sections 5, 6 et 7 de `unslop-tells`, le contraste depuis les variables du
fichier ou les couleurs échantillonnées, les tailles de texte, et la présence
d’écrans de chargement, vide et erreur.

## Application native

Aucun changement : utilise `unslop-ios`, `unslop-android` et `unslop-stacks`, et
une capture sur simulateur, émulateur ou appareil. Sans appareil, dis-le sous
« Non vérifié ».

## Une passe, pas plusieurs tours

- Regroupe les lectures et contrôles en une seule passe et lis un résultat
  compact. Ne regarde des captures que là où un nombre ou un signe demande
  l’œil.
- Cite les numéros de ligne des fichiers que l’utilisateur modifie (les sources),
  jamais d’un fichier généré ou minifié. Une ligne dans un paquet compilé ne dit
  rien à corriger.
- Pour une longue passe, envoie une ligne de statut après le premier lot
  d’appels d’outils.

## Qui fait quelle étape

- Le dépôt amont confiait les scripts au départ, puis un modèle moins coûteux
  pouvait faire les étapes qui suivent une liste fixe. Ce pack n’embarque aucun
  script : commence par la lecture du code avec les outils existants.
- Un modèle moins coûteux peut faire les vérifications à liste fixe et
  `follow-up` (vérifier que chaque constat précédent a disparu sur les mêmes
  écrans, avec le même test).
- Garde sur le modèle principal : lire le produit comme trois utilisateurs,
  juger l’aspect généré, la sévérité, les notes, le verdict et la direction d’un
  `treat`. Rien d’autre ne peut décider si un écran pourrait appartenir à un
  autre produit.
