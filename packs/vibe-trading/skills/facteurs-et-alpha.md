---
name: facteurs-et-alpha
title: Facteurs et alpha : IC, IR, quantiles et décroissance
description: À utiliser pour évaluer un facteur ou une famille d’alphas à partir de panneaux fournis. Calcule IC, IR, groupes quantiles, monotonicité, décroissance et combinaison, avec contrôle des tests multiples.
tags: vibe-trading, facteurs, alpha, ic, quantiles, decroissance
---

# Facteurs et alpha

Cette fiche adapte la recherche factorielle de Vibe-Trading. Un facteur est
une caractéristique observable ; un alpha est une règle qui tente d’en tirer
un avantage. Tester la capacité prédictive, pas l’histoire racontée autour du
facteur.

## Préparation

- Panneau de valeurs du facteur : dates en lignes, actifs en colonnes. Panneau
  de rendements futurs sur les mêmes dates et actifs. Vérifier l’alignement
  exact et signaler les cellules manquantes.
- Le rendement futur doit être observé après la date de calcul du facteur,
  jamais avant. Vérifier les dates de publication et les suspensions.
- Neutraliser ou signaler les expositions sectorielles, de taille et de
  devise si elles peuvent expliquer le résultat.
- Tester sur plusieurs régimes et tailles d’univers. Un facteur qui ne marche
  que sur quelques titres n’est pas un facteur.

## Mesures utiles

1. **IC** : corrélation transversale entre facteur et rendement futur à chaque
   date. Calculer la moyenne, l’écart-type, la part d’IC positifs et l’IR
   (moyenne divisée par écart-type). Un IC moyen très élevé doit d’abord faire
   suspecter une fuite d’information.
2. **Quantiles** : trier les actifs en groupes, par exemple cinq, puis mesurer
   la dispersion des rendements. Vérifier la monotonicité, l’écart entre le
   groupe haut et le groupe bas, et la stabilité des courbes.
3. **Décroissance** : comparer l’IC et l’écart haut-bas sur plusieurs horizons
   de détention. Un facteur qui s’éteint vite impose des coûts de rotation.
4. **Combinaison** : standardiser les facteurs, puis combiner à poids égal,
   pondérés par l’IC passé ou orthogonalisés si les facteurs sont corrélés.
   Utiliser seulement une fenêtre passée pour les poids, sans regarder le
   futur.

## Pièges

- Un IC négatif peut être utile en inversant le signal, mais vérifier la
  stabilité avant de conclure.
- Tester cent variantes produit des faux positifs par hasard : signaler le
  nombre de tests et corriger ou valider hors échantillon.
- Un facteur peut être un proxy d’un autre facteur ou d’un secteur.
- Les rendements futurs doivent inclure les coûts et la rotation pour être
  interprétables comme un alpha exploitable.

## Sortie attendue

Tableau par facteur : période, nombre d’actifs et de dates, IC moyen, IR,
part d’IC positifs, monotonie, écart haut-bas, décroissance, coûts et limites.
Verdict : non concluant, fragile ou robuste, avec les preuves. Aucun facteur
n’est présenté comme une garantie de gain.
