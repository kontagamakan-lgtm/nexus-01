---
name: unslop-rtl
title: Revue des interfaces de droite à gauche
description: Règles pour l’arabe, le persan, l’ourdou et l’hébreu : direction, côtés logiques, miroir des icônes, typographie, nombres et texte mixte, vérifications.
---
# De droite à gauche

Lis cette fiche d’abord quand un écran est en arabe, persan, ourdou ou hébreu,
ou doit l’être. Quand elle contredit une passe de traitement, elle gagne : une
mise en page miroir qui se lit correctement passe avant toute correction
visuelle.

## Poser la direction une fois

- L’élément racine porte `dir="rtl"` et le bon `lang` (`ar`, `fa`, `ur`, `he`).
  En natif, utilise la direction de mise en page de la plateforme : SwiftUI et
  UIKit suivent la langue, Compose suit `LocalLayoutDirection`, Flutter suit
  `Directionality`, React Native suit `I18nManager`.
- Un produit qui change de langue règle `dir` à partir de la langue, pas à
  partir d’un réglage introuvable pour l’utilisateur.
- N’imite jamais le droite-à-gauche avec `text-align: right` sur une page de
  gauche à droite. Listes, tableaux, formulaires et ordre de focus restent à
  l’envers.

## Côtés logiques, pas gauche et droite

- `margin-left`, `padding-right` deviennent `margin-inline-start`,
  `padding-inline-end`.
- `left: 0`, `right: 0` deviennent `inset-inline-start: 0`,
  `inset-inline-end: 0`.
- `text-align: left` devient `text-align: start`.
- `border-left` et le rayon en haut à gauche deviennent `border-inline-start` et
  le rayon logique correspondant.
- Tailwind : `ml-4 pr-2 left-0 text-left rounded-l-lg border-l` devient `ms-4
  pe-2 start-0 text-start rounded-s-lg border-s`.
- SwiftUI : `.padding(.leading)` au lieu de `.padding(.left)`. Compose :
  `Modifier.padding(start = 8.dp)` ; évite `absolutePadding`. Flutter :
  `EdgeInsetsDirectional.only(start: 8)` au lieu de `EdgeInsets.only(left: 8)`.

Quand une valeur doit changer selon la direction, utilise les variantes `rtl:`
et `ltr:` ou `:dir(rtl)`, pas une seconde feuille de style.

## Miroir ce qui pointe, garde ce qui ne pointe pas

- Miroir : flèches de retour et d’avance, chevrons de liste et de fil d’Ariane,
  remplissage d’une barre de progression, piste d’un curseur, chronologie, côté
  de la barre latérale, position du bouton de fermeture.
- Garde : commandes de lecture (lecture, retour arrière), horloges, coche,
  téléphone, appareil photo, graphiques dont l’axe des abscisses est le temps
  (garde le temps de gauche à droite sauf attente explicite), logos et
  photographies.
- Une icône qui contient du texte ou une main (un stylo, un avion d’envoi) suit
  le jeu de la plateforme. SF Symbols et Material Symbols fournissent déjà les
  formes miroir.

## Typographie

- L’interlettrage est de 0 pour l’écriture arabe. L’espacement casse les
  liaisons entre lettres : un style de petites capitales espacées repris du latin
  est un défaut, pas un choix de goût.
- L’arabe n’a ni italique ni capitales. L’emphase vient de la graisse ou de la
  taille. Un faux penché ou un faux gras fabriqué depuis une police latine est
  un signe.
- Choisis une famille dessinée pour l’écriture, avec de vraies graisses, et
  charge-la. Une police latine qui retombe sur la police système donne deux
  polices sur une ligne. Une famille que personne n’a choisie, sur tous les
  écrans, c’est le même défaut que Inter sur un site latin.
- L’arabe demande plus d’interligne que le latin : environ 1,6 à 1,8 pour le
  texte et 1,3 à 1,4 pour les titres, sinon les points et voyelles sont coupés.
- Ne réduis pas l’arabe pour imiter la hauteur d’une capitale latine. Il se lit
  petit à taille égale.

## Nombres et texte mixte

- Un seul système de chiffres par écran. Les chiffres occidentaux conviennent à
  la plupart des produits ; les chiffres arabes orientaux ou persans conviennent
  là où les utilisateurs les attendent. Jamais les deux côte à côte.
- Un mot latin, un nombre signé, un numéro de téléphone ou un code dans un
  texte de droite à gauche s’isole avec `bdi` ou `unicode-bidi: isolate`, pour
  que la ponctuation ne saute pas du mauvais côté. Une variation signée comme
  `+12 %` reste de gauche à droite : mets-la dans `bdi dir="ltr"`.
- Utilise la ponctuation de l’écriture dans le texte courant : virgule arabe
  `،` et point d’interrogation `؟`.
- Les champs de courriel, d’URL, de code et de numéro de carte restent en
  `dir="ltr"` même sur un écran de droite à gauche.

## Copie

- Les règles de copie tiennent dans toutes les langues : pas de titre de
  bienvenue, pas de promesse creuse, pas de points d’exclamation comme
  personnalité, pas de nombres inventés. Traduis le sens d’un libellé, pas ses
  lettres.
- Un texte religieux ou cité est posé simplement dans une police de lecture,
  exactement comme la source le fournit. Aucun dégradé, éclat ni animation sur
  lui.

## Vérifier

- Passe l’application ou la page en langue de droite à gauche et parcours la
  tâche principale. Ordre de focus, sens du balayage et geste de retour partent
  de la droite.
- Capture chaque écran modifié dans les deux directions si possible. Cherche ce
  qui reste à gauche alors qu’il devrait avoir bougé : barre latérale, flèche de
  retour, badge sur un avatar, point de non-lu.
- Aucun détecteur n’est embarqué : vérifie à la main les côtés physiques et
  l’interlettrage dans les fichiers qui déclarent une langue de droite à gauche
  ou contiennent du texte arabe ou hébreu. Les composants qui ne disent pas leur
  direction échappent à la lecture du code : contrôle-les à l’écran.
