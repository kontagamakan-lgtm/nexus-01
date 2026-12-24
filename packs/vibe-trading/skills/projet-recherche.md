---
name: projet-recherche
title: Projet de recherche : idées, notes versionnées et suivi de décroissance
description: À utiliser pour conserver une question de recherche, ses hypothèses, ses notes, ses versions et ses tests dans le temps. Organise les étapes et la décroissance sans modifier l’auto-évolution.
tags: vibe-trading, projet, recherche, memoire, version, decroissance
---

# Projet de recherche

Cette fiche adapte les projets de recherche de Vibe-Trading. Un projet
rassemble le travail sur une question dans la durée : idées, notes, versions
et preuves. Dans NEXUS-01, utiliser la mémoire projet, les notes et les
Propositions existantes ; ne créer aucun stockage parallèle ni aucune écriture
automatique dans l’auto-évolution.

## Structure minimale

- **Question** : une phrase, l’univers, l’horizon, la devise et la date de
  départ. Si la question est trop large, la découper en sous-questions.
- **Idées** : hypothèse, stratégie ou facteur. Étape : exploration, test,
  validée, rejetée, surveillance. Pour une stratégie ou un facteur, cycle de
  vie : créé, en test, actif, surveillé, dégradé, désactivé.
- **Notes** : une note datée par constat important. Chaque nouvelle version
  s’ajoute ; elle ne remplace pas l’ancienne. Indiquer la date des données,
  les preuves et le statut de vérification.
- **Liens** : relier l’idée aux notes, aux essais, aux journaux et aux
  décisions concernées. Un résultat sans lien avec sa question est difficile
  à auditer.

## Cycle de travail

1. Écrire la question et ce qui serait considéré comme un échec.
2. Définir la règle, les données et le protocole avant le test.
3. Tester sur une période de développement, puis sur une période réservée.
4. Enregistrer le résultat, les coûts, les limites et les hypothèses
   abandonnées, même quand le résultat est mauvais.
5. Décider : poursuivre, réduire, rejeter ou mettre sous surveillance.

## Suivi de décroissance

Pour une idée active, comparer les fenêtres récentes à la référence de
validation : rendement après coûts, volatilité, drawdown, ratio de Sharpe,
taux de réussite, nombre de signaux, turnover et coûts. Si l’écart dépasse le
seuil fixé à l’avance ou si la thèse est invalidée, passer en surveillance ou
désactiver l’idée. Ne pas masquer une dégradation par un changement de
paramètre non testé.

## Règles de conservation

- Ne jamais réécrire une note passée pour faire disparaître une erreur.
  Ajouter une correction datée.
- Ne pas enregistrer de secret, de donnée personnelle brute ni de journal
  courtier complet dans un projet.
- Toute leçon devient une Proposition à relire, pas une modification
  automatique d’une compétence ou d’une règle.
- La source reste `vibe-trading` ou la source d’origine de l’utilisateur, sans
  mélange avec l’auto-évolution.

## Sortie attendue

Fiche de projet concise : question, idées avec étape, notes récentes avec
dates, preuves liées, décisions ouvertes, alertes de décroissance et prochaine
échéance de revue. Pas de conseil d’achat ou de vente.
