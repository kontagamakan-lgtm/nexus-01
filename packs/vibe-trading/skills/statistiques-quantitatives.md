---
name: statistiques-quantitatives
title: Statistiques quantitatives : stationnarité, cointégration et GARCH
description: À utiliser quand une affirmation financière demande un test de significativité, de stationnarité, de cointégration, de volatilité ou de régression. Décrit le test, les hypothèses et les pièges.
tags: vibe-trading, statistiques, adf, cointegration, garch, bootstrap
---

# Statistiques quantitatives

Cette fiche adapte les méthodes statistiques de Vibe-Trading. Un test ne
prouve pas une stratégie : il mesure si les données sont compatibles avec une
hypothèse, dans les limites de l’échantillon.

## Tests à connaître

- **Stationnarité (ADF)** : tester les prix et les rendements séparément. Un
  prix est souvent non stationnaire ; régresser deux prix non stationnaires
  peut produire une corrélation trompeuse. Si le test échoue, différencier ou
  tester la cointégration.
- **Cointégration** : deux séries non stationnaires peuvent partager un
  équilibre de long terme. Vérifier d’abord chaque série, aligner les dates et
  calculer le ratio de couverture, le spread, le z-score et la demi-vie du
  retour à la moyenne. Une demi-vie supérieure à l’horizon de détention rend
  le signal inutilisable.
- **Causalité de Granger** : mesure un pouvoir prédictif passé, pas une cause
  physique. Un troisième facteur commun peut expliquer les deux séries.
  Plusieurs décalages testés augmentent le risque de faux positif.
- **GARCH** : modélise le regroupement de volatilité. Vérifier la persistance
  (alpha + bêta), la volatilité de long terme et la convergence du modèle.
  Comparer plusieurs spécifications et signaler les paramètres instables.
- **Régression** : vérifier linéarité, valeurs extrêmes, hétéroscédasticité,
  autocorrélation des résidus et colinéarité (VIF). Utiliser des erreurs
  robustes si nécessaire. Un R² élevé ne prouve pas la causalité.
- **Bootstrap** : rééchantillonner avec une graine notée pour obtenir un
  intervalle de confiance. Distinguer l’incertitude d’échantillonnage de la
  persistance future de l’avantage.

## Bonnes pratiques

- Écrire l’hypothèse nulle et le seuil avant de lancer le test.
- Donner la taille d’échantillon, la période, la fréquence et les valeurs
  manquantes.
- Ne pas comparer des p-values de tests différents sans le dire.
- Corriger ou signaler les tests multiples (Bonferroni, Holm ou contrôle du
  taux de fausses découvertes).
- Distinguer significativité statistique et importance économique après coûts.
- Si les conditions du test ne sont pas respectées, écrire « test non
  applicable » au lieu de forcer une conclusion.

## Sortie attendue

Tableau : test, hypothèse, statistique, p-value ou intervalle, conclusion et
limite. Une phrase de prudence sur la causalité, l’échantillon et la
généralisation. Aucune décision d’investissement automatique.
