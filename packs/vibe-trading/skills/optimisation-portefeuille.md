---
name: optimisation-portefeuille
title: Optimisation de portefeuille : poids, contraintes et rotation
description: À utiliser pour proposer ou comparer des pondérations simulées à partir de rendements fournis. Compare poids égaux, parité de risque, volatilité égale et variance moyenne, avec contraintes et coûts.
tags: vibe-trading, portefeuille, allocation, risque, rotation
---

# Optimisation de portefeuille

Cette fiche adapte les méthodes d’allocation de Vibe-Trading. Une optimisation
n’est utile que si les hypothèses sont explicites et si le résultat résiste à
l’incertitude des entrées. Aucun portefeuille réel n’est modifié.

## Entrées et contraintes

Lister les actifs, la période, la fréquence, la devise, les rendements et les
matrices de corrélation. Vérifier les données manquantes et les actifs trop
récents. Demander à l’utilisateur ses contraintes : poids maximal par ligne,
secteur, liquidité, interdiction de vente à découvert, rotation maximale,
niveau de risque acceptable. Ne pas ajouter de levier par défaut.

## Méthodes à comparer

- **Poids égaux** : référence simple et robuste.
- **Volatilité égale ou inverse de la volatilité** : réduit le poids des
  actifs très volatils ; sensible aux estimations récentes.
- **Parité de risque** : répartit la contribution au risque ; vérifier la
  stabilité de la matrice de corrélation.
- **Diversification maximale** : cherche des expositions peu corrélées ; les
  corrélations montent en crise.
- **Variance moyenne** : rendement espéré et covariance ; très sensible aux
  erreurs d’estimation. Préférer des contraintes, une estimation robuste ou
  une régularisation, et comparer hors échantillon.
- **Rotation contrôlée** : ajouter un coût de transaction et une pénalité de
  rotation ; sinon l’optimiseur produit un portefeuille impossible à gérer.

## Évaluation

Comparer les portefeuilles sur une période réservée et après coûts. Regarder
la volatilité, le drawdown, la concentration, le turnover, la contribution au
risque et la sensibilité aux entrées. Une allocation qui change fortement pour
une petite variation des rendements espérés est instable.

## Sortie attendue

Tableau des méthodes avec poids proposés, contraintes respectées ou violées,
rotation estimée, coûts, risque et limites. Distinguer poids cibles et plages
de dérive. Rappeler que ce n’est pas une recommandation personnalisée et
qu’aucun ordre n’est passé.
