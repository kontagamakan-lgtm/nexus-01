---
name: analyse-quantitative
title: Analyse quantitative : tendance, momentum et volatilité sans illusion
description: À utiliser pour analyser des séries de prix ou de volumes. Calcule et interprète moyennes, RSI, bandes, niveaux, tendance, momentum et volatilité à partir de données fournies, avec limites et sans surinterpréter.
tags: autohedge, quantitatif, indicateurs, volatilite, tendance
---

# Analyse quantitative

Cette fiche reprend le rôle quantitatif d’AutoHedge : évaluer tendance,
momentum, retour à la moyenne, volume et niveaux, puis produire des scores
accompagnés de leurs limites. Les indicateurs ne prédisent pas l’avenir ; ils
résument le passé avec des hypothèses.

## Préparation des données

- Vérifier symbole, source, période, fréquence, devise et fuseau. Noter les
  dates manquantes, les doublons, les splits et les dividendes.
- Dire si les prix sont ajustés. Ne pas mélanger clôtures ajustées et brutes.
- Calculer uniquement sur les données fournies. Aucune donnée inventée ni
  complétée par supposition.
- Pour les séries courtes, signaler que les indicateurs sont instables et
  éviter les conclusions chiffrées précises.

## Mesures utiles

1. **Tendance** : moyennes mobiles simple et exponentielle sur plusieurs
   fenêtres, pente, position du prix, croisements. Un croisement est un signal
   retardé, pas une certitude.
2. **Momentum** : variation sur plusieurs horizons, RSI avec période et
   seuils précisés. Un RSI extrême peut durer ; il ne signifie pas à lui seul
   un retournement.
3. **Volatilité et bandes** : écart-type des rendements, amplitude, bandes de
   Bollinger avec paramètres. Distinguer volatilité réalisée et volatilité
   implicite si les données existent.
4. **Retour à la moyenne** : écarts à une moyenne ou à une bande, mais
   vérifier d’abord si la série est stationnaire ou en rupture. Une baisse
   durable n’est pas un retour à la moyenne.
5. **Volume et liquidité** : volume relatif, tendance du volume, écarts
   bid-ask et profondeur s’ils sont fournis. Volume faible signifie souvent
   sortie difficile.
6. **Niveaux** : support, résistance et pivot calculés avec une méthode
   explicitée. Un niveau touché plusieurs fois n’est pas un mur infranchissable.

## Scores et probabilités

AutoHedge utilise des scores entre 0 et 1. Si tu en produis, indique la
formule, les bornes et les entrées, puis rappelle qu’un score n’est pas une
probabilité calibrée. Ne calcule pas de « probabilité de succès » sans
échantillon suffisant, définition claire de l’événement et validation hors
échantillon. Sans cela, écris « confiance qualitative ».

## Contrôles anti-erreur

- Pas de biais de lookahead : ne jamais utiliser une donnée publiée après la
  décision simulée.
- Pas de sur-optimisation : éviter de choisir les paramètres qui collent le
  mieux au passé récent.
- Comparer à une référence simple, comme une conservation passive sur la même
  période, et signaler les coûts.
- Séparer ce que disent plusieurs indicateurs de ce qu’ils répètent. Des
  indicateurs corrélés ne sont pas des confirmations indépendantes.

## Sortie attendue

Tableau des indicateurs avec valeur, période, interprétation et limite ;
forces, faiblesses et contradiction principale ; scénarios favorables et
défavorables ; données manquantes. Pas de cible de prix présentée comme
certaine, pas de conseil d’achat ou de vente.
