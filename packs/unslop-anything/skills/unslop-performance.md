---
name: unslop-performance
title: Repérer les risques de performance sans les inventer
description: Séparer ce que le code permet de soupçonner de ce qui est réellement mesuré : signes statiques, profilage par pile et ligne Performance toujours honnête dans le rapport.
---
# Performance

Les bogues, les ralentissements et les plantages forment ensemble le plus gros
groupe de plaintes dans les avis négatifs : environ un tiers sur l’App Store et
deux cinquièmes sur Google Play, plus que tout ce qu’une passe de design peut
corriger. Une revue de design ne peut pas les mesurer. Cette fiche liste ce que
le code permet de soupçonner et empêche le rapport de promettre une santé qu’il
n’a pas constatée.

## La règle

La performance n’est jamais notée à partir du code seul. Chaque rapport porte
une ligne `Performance:` :

- `Non profilée.` suivi des pistes statiques, quand tu as seulement lu le code.
  C’est le cas par défaut.
- `Profilée sur <appareil ou émulateur>, <type de build>, avec <outil>:` suivi
  des nombres, quand tu as réellement mesuré.

Un simulateur ou une compilation de débogage n’est pas une preuve de vitesse.
Dis lequel a produit le nombre.

## Ce que le code peut montrer

Ce sont des pistes. Rapporte-les sous « Visible » avec « soupçonné », pas comme
des problèmes mesurés.

**Listes**

- Éléments générés dans un conteneur de défilement simple au lieu d’une liste
  virtualisée.
- React Native : `FlatList` sans `keyExtractor`, avec une fermeture `renderItem`
  recréée à chaque rendu, ou sans `getItemLayout` sur des lignes à hauteur fixe ;
  FlashList sans `estimatedItemSize` sur les anciennes versions.
- SwiftUI : `List` ou `ForEach` sur une collection sans identité stable.
- Compose : `LazyColumn` dont les éléments n’ont pas de clé, ou lambdas et
  collections instables qui recomposent chaque ligne.
- Flutter : `ListView(children:)` avec beaucoup d’enfants au lieu de
  `ListView.builder`.

**Fil principal**

- Analyse JSON, tri, filtrage ou traitement d’image dans un rendu, un `body`, un
  composable ou une méthode de construction.
- Lectures synchrones du stockage (stockage asynchrone en boucle, grosses
  valeurs dans les préférences système, écriture sur le fil principal).
- Appels réseau ou base de données lancés depuis la construction de la vue au
  lieu d’une tâche ou d’un effet.

**Images**

- Images distantes pleine taille affichées en vignettes sans redimensionnement
  ni bibliothèque de cache déjà présente dans le projet.
- Grosses images intégrées en PNG là où un catalogue d’assets ou un vecteur
  suffirait.

**Démarrage**

- Chaque bibliothèque tierce initialisée avant la première image.
- Polices, configuration distante et audience qui bloquent le premier écran.

**Web**

- Images sans `width` et `height` ni rapport d’aspect : la page saute au
  chargement.
- Images principales non préchargées, ou toutes les images chargées avec
  empressement.
- Polices web qui bloquent le texte sans `font-display`, ou quatre familles et
  graisses là où une suffit.
- Composants client et grosses bibliothèques livrés pour du contenu qui pourrait
  être rendu côté serveur.
- Lecture et écriture de la mise en page dans la même image, dans un
  gestionnaire de défilement.

**Animation**

- Animations pilotées en JavaScript sur React Native là où le pilote natif ou
  Reanimated existe.
- Animations de mise en page sur chaque ligne de liste.

## Comment profiler, par pile

Seulement si l’utilisateur le demande et si tu peux lancer l’application.
Utilise des compilations de publication ou de profil sur un appareil physique
quand c’est possible.

- **SwiftUI, UIKit** : Instruments (profileur de temps, blocages, modèle SwiftUI).
  Lis les blocages de plus de 250 ms, les comptes de rendu et le temps du fil
  principal au défilement.
- **Compose, vues Android** : profileur Android Studio, Macrobenchmark ou
  `dumpsys gfxinfo`. Lis le pourcentage d’images saccadées, le temps de démarrage
  et les recompositions dans l’inspecteur de mise en page.
- **React Native, Expo** : moniteur de performance, profileur React DevTools ou
  Flashlight sur Android. Lis les images par seconde des fils JavaScript et
  interface au défilement, et les durées de validation.
- **Flutter** : vue Performance de DevTools en mode profil. Lis les temps de
  construction et de rastérisation au-dessus de 16 ms, et les saccades de
  nuanceur.
- **Ionic, Capacitor** : inspecteur web Safari ou Chrome DevTools sur la WebView
  de l’appareil. Lis les tâches longues, les décalages de mise en page et les
  images par seconde au défilement.
- **Web** : Lighthouse sur une compilation de production, panneau Performance
  des DevTools avec limitation du processeur, données de terrain du Chrome UX
  Report si le site a du trafic. Lis LCP, INP et CLS, les tâches de plus de
  50 ms et la taille du paquet par route.

## Ce qu’il faut écrire

Sous « Visible », pour chaque piste : le fichier et la ligne, ce qui est
soupçonné et la correction. Sous « Non vérifié », toujours : « Performance non
profilée », sauf si tu l’as mesurée. Si l’utilisateur a demandé précisément la
performance et que tu n’as pas pu profiler, dis-le dans la phrase de verdict au
lieu de l’enterrer.

N’ajoute aucun outil et n’installe rien pour mesurer : utilise seulement ce que
la session permet réellement. Si aucun profilage n’est possible, dis-le.
