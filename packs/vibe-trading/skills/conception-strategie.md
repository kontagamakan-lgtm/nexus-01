---
name: conception-strategie
title: Conception de stratégie : écrire la règle avant de la tester
description: À utiliser pour transformer une idée en règle de simulation testable. Définit univers, signal, entrée, sortie, taille, coûts, période réservée et critères d’abandon avant tout calcul.
tags: vibe-trading, strategie, signal, protocole, simulation
---

# Conception de stratégie

Cette fiche adapte les méthodes de génération de stratégies de Vibe-Trading.
Une stratégie n’est pas une intuition : c’est une règle écrite, testable et
réfutable. Écrire la règle avant de regarder les résultats pour éviter
d’ajuster le passé.

## Fiche de décision

1. **Hypothèse économique** : pourquoi ce signal pourrait fonctionner, qui
   serait de l’autre côté, et pourquoi l’écart ne disparaît pas tout de suite.
2. **Univers et données** : actifs, place, devise, période, fréquence, champs,
   ajustements et source. Vérifier les données disponibles à chaque date.
3. **Signal** : formule claire ou règle qualitative. Ce qui est calculé,
   sur quelle fenêtre, avec quels seuils, à quel moment exact.
4. **Entrée et sortie** : conditions symétriques ou non, délai d’exécution,
   sortie sur invalidation, sur temps ou sur signal opposé. Prévoir les cas
   où aucun signal n’existe.
5. **Taille** : mode de répartition, exposition maximale, perte maximale par
   idée et par portefeuille. Pas de levier sans règle explicite de
   l’utilisateur et jamais dans une réponse présentée comme sûre.
6. **Coûts et contraintes** : commission, spread, slippage, financement,
   taxes, liquidité, frais de rotation. Une stratégie fragile aux coûts est un
   avertissement, pas un détail.
7. **Référence** : conservation passive et règle simple comparable, testées
   sur la même période avec les mêmes coûts.
8. **Protocole** : période de développement, période réservée, tests de
   paramètres voisins, tests par régime, critères d’abandon. Ne pas toucher à
   la période réservée avant la conclusion.

## Pièges à refuser

- Choisir le signal après avoir vu la courbe de résultat.
- Ajouter des conditions jusqu’à obtenir une courbe flatteuse.
- Utiliser un prix de clôture pour décider au même moment, ou des données
  publiées après la décision.
- Comparer des fréquences ou des devises différentes sans les aligner.
- Confondre corrélation, causalité et avantage durable.
- Exécuter une règle sur un compte réel : hors périmètre NEXUS-01.

## Sortie attendue

Fiche de stratégie en une page : question, univers, signal, entrée, sortie,
taille, coûts, critères de succès et d’abandon, limites connues, données
manquantes. Mention : « protocole de simulation, pas un conseil ». Proposer un
seul test à la fois.
