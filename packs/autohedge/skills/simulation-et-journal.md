---
name: simulation-et-journal
title: Simulation et journal : mesurer une stratégie sans se raconter d’histoires
description: À utiliser pour évaluer un backtest, une simulation ou un journal de décisions. Contrôle les biais, les coûts, la taille d’échantillon et les colonnes de traçabilité, sans fabriquer ni modifier de résultat.
tags: autohedge, simulation, backtest, journal, audit
---

# Simulation et journal

AutoHedge journalise des décisions et fournit un exemple de simulation de
tenue de marché. Cette fiche sert à évaluer une stratégie papier et à tenir
un journal exploitable, sans exécuter ni inventer de trades.

## Qualité d’un backtest ou d’une simulation

1. **Question et règle** : écrire la règle avant de regarder le résultat.
   Préciser l’univers, la période, la fréquence, les entrées, les sorties, la
   taille et les conditions d’arrêt.
2. **Données** : source, dates, ajustements, actifs disparus ou introduits.
   Signaler le biais de survivance, les trous et les prix synthétiques.
3. **Absence de lookahead** : à chaque décision simulée, n’utiliser que les
   données disponibles à cet instant. Vérifier les publications, les heures de
   clôture et les fuseaux.
4. **Coûts et exécution** : commission, spread, slippage, impact, financement
   et taxes. Simuler les fills partiels et les périodes sans liquidité. Une
   stratégie qui gagne avant coûts peut perdre après.
5. **Robustesse** : tester plusieurs périodes, actifs et paramètres voisins.
   Garder une période hors échantillon. Éviter de choisir le réglage le plus
   flatteur après coup.
6. **Taille d’échantillon** : afficher le nombre de trades ou d’observations.
   Avec dix trades, un rendement annualisé n’a pas de valeur sérieuse.
7. **Mesures** : rendement cumulé, rendement annualisé si pertinent, volatilité,
   drawdown maximal et durée, ratio gain/perte, taux de réussite, coût total,
   exposition moyenne, nombre de trades. Ne pas présenter le ratio de Sharpe
   sans préciser la fréquence de calcul et le taux sans risque.
8. **Référence** : comparer à une conservation passive ou à une stratégie
   simple sur la même période, avec les mêmes coûts.

## Journal minimal

Une ligne par décision simulée avec : identifiant, date et heure, actif,
sens, thèse liée, prix de référence, taille, invalidation, objectif, coûts
estimés, source des données, statut (prévu, simulé, annulé, clôturé), prix de
sortie simulé, résultat après coûts, raison de sortie et erreur reconnue.

Pour une clôture, ajouter une revue courte : le plan a-t-il été suivi, la
thèse était-elle correcte, le résultat est-il dû au hasard, au marché ou au
processus ? Ne pas réécrire l’historique pour embellir le journal.

## Sortie attendue

Fiche d’audit de la simulation : hypothèses, qualité des données, liste des
biais possibles, résultats avec incertitude et coûts, limites, et trois
améliorations concrètes à tester séparément. Rappeler que les performances
passées simulées ne garantissent rien et que ce n’est pas un conseil
financier. Ne modifie aucun fichier de journal sans demande explicite.
