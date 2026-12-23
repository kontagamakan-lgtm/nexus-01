---
name: unslop-stacks
title: Repères pour les piles multiplateformes
description: Repères et défauts propres à React Native, Expo, Flutter, Ionic, Capacitor, Compose, SwiftUI, Angular Native et NativeScript, avec les briques natives à préférer.
---
# Piles multiplateformes

Utilise les guides de la plateforme visée (`unslop-ios`, `unslop-android`) en
plus de cette fiche. Préfère les briques natives de la pile à une imitation.

## Briques à préférer

- **SwiftUI** : pile de navigation, `TabView`, listes avec identité stable,
  `ContentUnavailableView`, retours par `.sensoryFeedback`.
- **UIKit** : `UINavigationController`, `UITabBarController`, listes
  `UICollectionView`, `UIRefreshControl`, `UISheetPresentationController`,
  SF Symbols, `preferredFont(forTextStyle:)`,
  `UIContentUnavailableConfiguration`.
- **Jetpack Compose** : `Scaffold`, `TopAppBar`, `NavigationBar`,
  `NavigationSuiteScaffold`, `LazyColumn` avec clé, `PullToRefreshBox`,
  `ModalBottomSheet`, `MaterialTheme.typography`, `WindowInsets.safeDrawing`,
  `Modifier.imePadding()`.
- **React Native, Expo** : pile et onglets natifs quand disponibles, `FlatList`
  ou FlashList, `RefreshControl`, présentation modale native ou feuille déjà
  présente dans le projet, `Pressable`, `react-native-safe-area-context`,
  `KeyboardAvoidingView`, `expo-haptics`.
- **Flutter** : `NavigationBar`, barre d’onglets Cupertino, routes de page de
  plateforme, `ListView.builder`, `RefreshIndicator`, feuilles modales,
  `Theme.of(context).textTheme`, `SafeArea`, constructeurs adaptatifs,
  `HapticFeedback`.
- **Angular Native** : sa pile et ses onglets natifs, sa liste virtuelle native,
  sa présentation modale native ; il s’exécute sur Fabric de React Native :
  applique la ligne React Native à travers les composants Angular du projet.
- **NativeScript Angular** : `page-router-outlet`, `ActionBar`, `TabView`,
  `ListView`, service de dialogue modal, marges sûres de la plateforme, styles
  de texte de la plateforme, aucun survol de style web.
- **Ionic, Capacitor** : `ion-tabs`, `ion-nav` ou le routeur du cadre, `ion-header`,
  `ion-list`, `ion-refresher`, défilement virtuel pour les longues listes,
  `ion-modal` avec points de rupture, mode de plateforme,
  `env(safe-area-inset-*)`, `@capacitor/haptics`, aucun comportement réservé au
  survol.

## Défauts propres aux piles

**React Native et Expo**

- `TouchableOpacity` partout avec le fondu par défaut et aucun autre état
  d’appui ; préfère `Pressable` avec un vrai style d’appui.
- `Alert.alert` utilisé pour chaque erreur, succès et confirmation.
- Une seule `SafeAreaView` à la racine qui double les marges des en-têtes ou des
  barres d’onglets, ou les laisse sous l’encoche.
- Barre d’onglets ou pile en JavaScript qui recrée le natif et perd la sensation
  native.
- Restes du modèle Expo : teinte par défaut, `ParallaxScrollView` et `HelloWave`
  des écrans de départ, `ThemedText` sans vraie échelle derrière.

**Flutter**

- Composants Material sur iOS là où un constructeur adaptatif ou un équivalent
  Cupertino existe.
- `Colors.deepPurple` encore utilisé comme couleur de départ de `flutter create`.
- `WillPopScope`, déprécié et contraire au retour prédictif ; utilise `PopScope`.
- Échelle de texte fixée ou bloquée pour éviter le débordement au lieu de
  corriger la mise en page.

**Ionic et Capacitor**

- Mode Android forcé sur iOS, ou mode iOS forcé sur Android, sans raison de
  marque.
- CSS d’ordinateur : survols, largeurs maximales étendues, grilles à plusieurs
  colonnes sur un téléphone.
- Absence de `viewport-fit=cover` et de marges sûres : les en-têtes passent sous
  l’encoche.

**Compose et SwiftUI**

- Aperçus remplis de données inventées qui finissent comme vrai état vide.
- Une carte ou un fond arrondi sur chaque ligne au lieu d’une liste.

**Angular Native et NativeScript**

- Onglets ou navigation WebView au lieu des contrôles natifs quand ils existent.
- Styles de survol et tailles de texte fixes repris du web.

## Vérifier

- Choisis la plateforme et sa compétence de guide avant de juger.
- Vérifie sur un appareil ou un émulateur de chaque plateforme ciblée, pas
  seulement sur la plateforme de développement.
- Sans appareil, dis-le sous « Non vérifié » et limite-toi au code.
