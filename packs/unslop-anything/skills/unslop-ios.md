---
name: unslop-ios
title: Revue anti-slop sur iPhone et iPad
description: Repères iOS et iPadOS : structure par onglets et pile, contrôles système, Dynamic Type, couleurs sémantiques, mouvement et retours haptiques, vérifications sur Simulateur et appareil.
---
# iOS et iPadOS

Pour tout ce qui sort sur du matériel Apple : SwiftUI, UIKit et les piles
multiplateformes sur iPhone et iPad. La question pour chaque écran : une personne
habituée à l’iPhone depuis dix ans lui ferait-elle confiance, ou s’arrêterait-elle
sur un contrôle presque juste ?

## Structure

- Barre d’onglets pour deux à cinq sections principales. Les onglets sont des
  lieux, jamais des actions. Pas de menu hamburger pour les destinations
  principales.
- Pile de navigation pour entrer dans un détail. Grands titres sur les écrans de
  premier niveau, repliés au défilement ; titres en ligne plus bas dans la pile.
- Feuilles pour les tâches courtes et autonomes, avec hauteurs partielles quand
  cela a du sens. Couverture plein écran pour les parcours immersifs seulement.
- Le retour par balayage depuis le bord fonctionne toujours. Un bouton de retour
  personnalisé ne doit pas coûter le geste.
- Zones sûres respectées : rien de cliquable sous l’îlot, la barre d’accueil ou
  les coins arrondis.

## Contrôles

- Contrôles système avant les contrôles personnalisés : `Toggle`, `Picker`,
  contrôle segmenté, `Stepper`, menu, menus contextuels, actions par balayage,
  dialogues de confirmation.
- SF Symbols pour les icônes, à la graisse et à l’échelle du style de texte. Ne
  mélange pas un jeu d’icônes web.
- Actions destructrices avec le rôle destructif et confirmation seulement quand
  la perte est réelle.
- Contenu de type réglages dans une liste regroupée encadrée, pas dans une pile
  de cartes.

## Typographie et couleur

- Dynamic Type par les styles de texte, du grand titre à la légende. Une police
  personnalisée s’adapte avec `relativeTo:` ou `UIFontMetrics`.
- SF Pro porte le texte courant, les libellés et les contrôles. Une police de
  marque sert aux moments d’affichage.
- Couleurs sémantiques : libellé, libellé secondaire, fond système, séparateur,
  teinte. Une valeur hexadécimale brute casse le mode sombre et le contraste
  renforcé.
- Une seule teinte pour les éléments interactifs. Ce n’est pas une décoration.
- Matériaux système derrière les barres et les feuilles. Les surfaces de contenu
  restent opaques.

## Mouvement et retours

- Transitions système : entrée dans la pile, feuille, fermeture en sens inverse.
  Une transition personnalisée qui combat le modèle de navigation désoriente.
- Réduire les animations remplace glissements et parallaxe par un fondu.
- Retours haptiques par `.sensoryFeedback` ou `UIFeedbackGenerator`, pour les
  confirmations et les changements de sélection, pas à chaque appui.

## Vérifier

- Ouvre l’application sur le Simulateur ou un appareil et capture en clair, en
  sombre, en contraste renforcé et au plus grand texte d’accessibilité, sur un
  iPhone de la taille d’un SE et sur un iPad en vue partagée si l’iPad est ciblé.
  Pense à remettre les réglages d’origine après le contrôle.
- Teste le retour par balayage sur chaque écran poussé.
- Avec VoiceOver, vérifie que chaque contrôle est nommé et dans l’ordre de
  lecture.
- Le Simulateur suffit pour la mise en page ; gestes, retours haptiques et
  performance demandent un appareil réel. Dis lequel tu as utilisé.
- Sans simulateur ni appareil, limite-toi au code et marque « non vérifié ».
