---
name: risque-et-dimensionnement
title: Risque et dimensionnement : perte maximale, exposition et stress
description: À utiliser pour évaluer le risque d’une décision simulée. Cadre la perte maximale, la taille, le drawdown, la liquidité, la volatilité, la VaR, l’ES et les stress tests, sans levier ni ordre réel.
tags: autohedge, risque, dimensionnement, drawdown, stress
---

# Risque et dimensionnement

Le rôle de gestion du risque d’AutoHedge intervient avant toute exécution.
Dans NEXUS-01, il produit une évaluation de risque et une fiche papier.
Aucune taille ne doit être présentée comme un conseil d’investissement.

## Données minimales

Capital de référence, devise, perte maximale acceptée sur la période, perte
maximale par idée, horizon, prix d’entrée envisagé en simulation, niveau
d’invalidation, volatilité, liquidité, corrélations et coûts estimés. Si une
donnée manque, le dire et ne pas calculer de taille précise.

## Calcul de base, en simulation

- **Risque par idée** : montant en devise que l’on accepte de perdre si
  l’invalidation est touchée. Ce n’est pas la taille de la position.
- **Distance au stop** : écart entre le prix d’entrée de référence et le
  niveau d’invalidation, en valeur absolue et en pourcentage.
- **Taille indicative** : risque par idée divisé par la distance au stop.
  Ajouter les frais et le slippage, puis plafonner par la liquidité et par la
  concentration maximale.
- **Perte réelle possible** : un stop peut être sauté, un actif peut ouvrir
  en gap, le slippage peut dépasser l’hypothèse. Toujours donner une perte
  stressée supérieure à la perte prévue.
- **Effet de levier** : ce pack ne recommande aucun levier. Si l’utilisateur
  en parle, montrer que la perte peut dépasser le capital engagé et refuser
  de le dimensionner comme un outil sûr.

## Mesures de risque

1. **Drawdown** : baisse maximale depuis un sommet et durée de récupération.
   Distinguer drawdown réalisé, simulé et latent.
2. **Volatilité** : écart-type des rendements sur une fenêtre précisée. Elle
   varie avec la fréquence et les périodes de stress.
3. **VaR** : perte potentielle à un niveau de confiance et un horizon donnés.
   Expliquer la méthode, ses hypothèses et le fait qu’elle ne mesure pas les
   queues extrêmes ni les ruptures.
4. **Expected Shortfall** : perte moyenne au-delà du seuil de VaR. Plus
   informative sur les queues, mais toujours dépendante du modèle et de
   l’échantillon.
5. **Grecques** : uniquement si des produits dérivés sont fournis. Présenter
   delta, gamma, vega, theta et rho comme sensibilités locales, pas comme des
   garanties. Sans données de modèle, ne pas inventer de chiffres.
6. **Liquidité** : volume, écart bid-ask, profondeur, délai de sortie. En
   stress, la liquidité peut disparaître au pire moment.

## Stress et corrélation

Tester au moins trois scénarios : choc de prix défavorable, double de
volatilité, liquidité divisée par deux ou corrélation qui augmente. Vérifier
si plusieurs positions misent en réalité sur le même facteur. Un portefeuille
de dix actifs corrélés reste une seule grosse position.

## Sortie attendue

Fiche de risque avec : risque accepté, perte prévue, perte stressée, taille
indicative ou refus de la calculer, drawdown historique, concentration,
liquidité, corrélations, limites et conditions d’arrêt. Terminer par
« simulation, pas un ordre ni un conseil financier ».
