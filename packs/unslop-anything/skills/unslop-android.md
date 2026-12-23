---
name: unslop-android
title: Revue anti-slop sur Android
description: Repères Android et Material 3 : barre de navigation, retour système, fenêtres bord à bord, contrôles Material, échelle typographique, rôles de couleur, mouvement et vérifications.
---
# Android

Pour tout ce qui sort sur Android : Jetpack Compose, vues Android et piles
multiplateformes sur téléphones, tablettes et pliables. La question pour chaque
écran : une personne Android de longue date ferait-elle confiance à cet écran,
ou trébucherait-elle sur une application iPhone déguisée en Material ?

## Structure

- Barre de navigation pour trois à cinq destinations principales sur téléphone ;
  rail de navigation ou tiroir permanent sur grand écran. N’étire pas la mise en
  page téléphone sur une tablette.
- Le retour système fonctionne toujours, avec l’aperçu du retour prédictif là où
  il est disponible. Intercepte le retour seulement pour protéger une perte de
  données réelle, avec `OnBackPressedCallback` ou `BackHandler`, jamais avec
  `onBackPressed`.
- Fenêtres bord à bord avec marges système : barre d’état, barre de navigation,
  découpe de l’écran et clavier (`WindowInsets.safeDrawing`, `Modifier.imePadding()`).
- Barre supérieure pour le contexte de l’écran. Un seul bouton flottant, et
  seulement quand l’écran a une action principale claire.

## Contrôles

- Composants Material 3 : boutons pleins, tonaux, contours et texte ; puces ;
  interrupteurs ; messages ; feuilles inférieures ; dialogues seulement pour les
  décisions qui doivent interrompre.
- Messages pour les retours passagers, avec une action quand l’annulation a du
  sens.
- Material Symbols pour les icônes, un seul style partout.
- Pas d’interrupteurs, de feuilles d’actions ni de chevrons de retour en forme
  iOS sur Android.

## Typographie et couleur

- Échelle typographique Material (affichage, titre, sous-titre, corps, libellé).
  Tailles en `sp` pour que le texte suive la taille choisie par l’utilisateur.
- Rôles de couleur (`primary`, `onPrimary`, `surface`, `surfaceContainer`,
  `outline`, `error`), jamais de valeur hexadécimale brute dans un composant.
- Couleur dynamique quand elle convient à la marque, avec un schéma de repli
  statique.
- Thème sombre conçu, pas inversé. L’élévation passe par les surfaces tonales.
- Si le fichier de couleurs contient encore `Purple40` et `Purple80` du modèle de
  projet, l’application n’a pas encore de décision de couleur.

## Mouvement et retours

- Mouvement Material : transformation de conteneur, axe partagé, fondu. Respecte
  « Supprimer les animations ».
- Retours haptiques par `HapticFeedbackConstants` ou `LocalHapticFeedback`, pour
  les confirmations et les appuis longs.

## Vérifier

- Capture sur un émulateur ou un appareil, en clair et en sombre, avec et sans
  couleur dynamique si l’application l’utilise, et à l’échelle de police 2.0.
  Relève la valeur d’origine avant de la changer et remets-la après.
- Vérifie un petit téléphone, puis une tablette ou un pliable si l’application
  les prend en charge.
- Vérifie le retour prédictif sur un appareil ou un émulateur Android 14 ou plus.
- Cherche dans les fichiers modifiés les valeurs hexadécimales et `Color(0x`
  hors du thème : chaque composant doit lire un rôle.
- Sans émulateur ni appareil, limite-toi au code et marque « non vérifié ».
  Gestes, fréquence d’affichage et performance demandent du matériel réel.
