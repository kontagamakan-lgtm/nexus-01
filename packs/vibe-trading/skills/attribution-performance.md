---
name: attribution-performance
title: Attribution de performance : Brinson, facteurs et timing
description: À utiliser pour expliquer d’où vient la performance d’un portefeuille ou d’une stratégie simulée. Décompose allocation, sélection, interaction, facteurs et timing par rapport à une référence.
tags: vibe-trading, attribution, brinson, facteurs, benchmark
---

# Attribution de performance

Cette fiche adapte l’attribution de performance de Vibe-Trading. Elle répond
à « pourquoi » le résultat est là, pas seulement « combien ». L’attribution
explique le passé et ne prédit pas sa répétition.

## Brinson par secteur

Pour chaque secteur : poids du portefeuille, poids de la référence, rendement
du portefeuille, rendement de la référence.

- Allocation = écart de poids multiplié par l’écart du rendement sectoriel de
  référence au rendement total de la référence.
- Sélection = poids de référence multiplié par l’écart de rendement entre
  portefeuille et référence dans le secteur.
- Interaction = écart de poids multiplié par l’écart de rendement.

La somme des trois effets égale le rendement actif si les poids totaux sont
comparables. Sur plusieurs périodes, ne pas additionner naïvement les effets :
les rendements se composent. Utiliser un enchaînement logarithmique et
signaler les éventuels écarts entre le modèle et le rendement publié
(transactions, liquidités, change, actions corporate). Quantifier l’écart
plutôt que le cacher dans la sélection.

## Facteurs et timing

- Régression du portefeuille sur le marché ou sur plusieurs facteurs : alpha,
  bêta, R² et significativité. Un alpha estimé sur peu de données est fragile.
- Vérifier la colinéarité des facteurs et la stabilité des bêtas dans le temps.
- Modèles de timing : tester si le bêta augmente dans les marches haussiers ou
  diminue dans les baissiers. Ces tests sont exploratoires, pas une preuve de
  talent.
- Comparer les ratios de capture haussier et baissier, et la régularité des
  résultats par période.

## Choix de la référence

La référence doit correspondre à l’univers, à la taille, au secteur et à la
devise. Changer de référence peut faire disparaître l’alpha. Donner le choix,
la justification et le résultat avant/après si c’est utile.

## Pièges

- Biais de survivance, données non ajustées, devises mélangées.
- Tests multiples : essayer plusieurs modèles et garder le plus favorable.
- Confondre attribution et prédiction.
- Attribuer au talent ce qui vient d’un facteur systématique ou d’une période
  particulière.

## Sortie attendue

Tableau des effets avec contribution et part du rendement actif ; résumé
alpha, bêta, R² et limites ; écart de réconciliation s’il existe ; conclusion
prudente et prochaine vérification. Aucune recommandation d’achat ou de vente.
