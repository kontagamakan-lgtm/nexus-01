---
name: pairs-statistiques
title: Paires statistiques : cointégration, ratio de couverture et demi-vie
description: À utiliser pour étudier deux actifs liés à partir de séries alignées. Vérifie stationnarité, cointégration, spread, z-score, demi-vie et ruptures, sans exécuter de trade.
tags: vibe-trading, paires, cointegration, spread, z-score
---

# Paires statistiques

Cette fiche adapte les méthodes de paires de Vibe-Trading. Une paire n’est pas
« deux courbes qui se ressemblent » : il faut un spread interprétable, une
relation stable et un retour à la moyenne plausible.

## Vérifications préalables

1. Aligner les dates des deux instruments. Ne pas joindre deux calendriers
   différents par position.
2. Vérifier la stationnarité de chaque série. Deux séries stationnaires ne
   forment pas une paire de cointégration classique.
3. Tester la cointégration sur une période de développement. Refaires le test
   sur une période réservée ; une relation qui disparaît n’est pas stable.
4. Estimer le ratio de couverture par régression, puis construire le spread.
   Documenter la méthode, l’ordonnée à l’origine et les résidus.
5. Calculer la demi-vie du spread. Une demi-vie très longue ou infinie signifie
   que le spread ne revient pas à la moyenne dans l’horizon utile.
6. Vérifier les ruptures structurelles, les splits, les dividendes, les
   changements de contrat et la liquidité des deux jambes.

## Signal et pièges

Calculer la moyenne et l’écart-type du spread sur une fenêtre glissante, puis
le z-score. Un z-score élevé peut signaler un écart temporaire ou une rupture
définitive. Prévoir un seuil de sortie, une limite de perte et un délai
maximal de détention.

La corrélation n’est pas la cointégration. Deux actifs très corrélés peuvent
diverger durablement. Les corrélations augmentent en crise et la relation
change avec le régime macro. Le ratio de couverture estimé sur le passé peut
être instable ; tester sa sensibilité.

Si les deux jambes ne sont pas négociables dans les mêmes conditions ou si une
jambe est difficile à vendre à découvert, la stratégie n’est pas applicable.
NEXUS-01 ne simule pas d’ordres réels et ne recommande pas de levier.

## Sortie attendue

Tableau : actifs, période, stationnarité, cointégration, ratio, demi-vie,
z-score actuel, seuils de développement et de validation, coûts estimés et
ruptures. Verdict : paire candidate, fragile ou rejetée. Aucun ordre.
