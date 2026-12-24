---
name: backtest-validation
title: Validation de backtest : hors échantillon, coûts et robustesse
description: À utiliser pour juger un backtest ou un résultat de simulation. Contrôle lookahead, survivance, coûts, fenêtres successives, Monte-Carlo, bootstrap et tests multiples, sans inventer de données.
tags: vibe-trading, backtest, validation, robustesse, couts
---

# Validation de backtest

Cette fiche adapte le protocole de validation de Vibe-Trading. Un bon
graphique passé ne prouve pas un avantage futur. Le but est de chercher les
raisons de ne pas croire le résultat avant de le résumer.

## Contrôles minimum

- **Question et règle** : la règle a-t-elle été écrite avant le test ? Les
  paramètres ont-ils été choisis hors de la période réservée ?
- **Données** : source, période, fréquence, ajustements, fuseaux, jours
  manquants, actifs disparus et cotations suspendues. Signaler le biais de
  survivance.
- **Antériorité** : aucun indicateur ne doit utiliser une donnée publiée après
  l’instant de décision. Vérifier les annonces, la date de publication et le
  délai de prise en compte.
- **Coûts** : commission, spread, slippage, impact, financement et taxes.
  Vérifier ce qui reste après coûts et après rotation.
- **Taille d’échantillon** : nombre de périodes, de signaux et de transactions.
  Avec peu de transactions, l’incertitude est large.
- **Référence** : comparer à une conservation passive ou à une règle plus
  simple sur la même période et avec les mêmes coûts.

## Tests de robustesse

1. **Fenêtres successives** : apprendre sur une fenêtre, tester sur la suivante,
  avancer pas à pas. Résumer la dispersion des résultats, pas un seul chiffre.
2. **Hors échantillon** : garder une période finale jamais utilisée pour les
  réglages. Si elle échoue, le dire clairement.
3. **Monte-Carlo** : simuler des tirages ou des ordres mélangés avec une graine
  explicite et notée. Comparer le résultat observé à la distribution simulée.
4. **Bootstrap** : donner un intervalle de confiance au ratio de Sharpe ou à
  la différence de deux stratégies. Préciser la méthode, la graine et le
  nombre de tirages.
5. **Tests multiples** : si plusieurs variantes ont été essayées, corriger la
  significativité ou signaler le risque de faux positif. Ne retenir que ce
  qui reste stable.
6. **Paramètres voisins** : tester des valeurs proches ; une falaise entre deux
  réglages est un signe de sur-ajustement.

## Conclusion

Sépare résultat brut, résultat après coûts et incertitude. Liste les limites
et les données manquantes. Si la preuve est faible, écris « non concluant ».
Ne promets aucun rendement et ne transforme pas un backtest en conseil.
