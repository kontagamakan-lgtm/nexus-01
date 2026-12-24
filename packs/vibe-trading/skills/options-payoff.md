---
name: options-payoff
title: Options et payoff : jambes, seuils, grecques et risques
description: À utiliser pour étudier une structure d’options à partir de paramètres fournis. Décrit payoff à l’échéance, valeur théorique, points morts, profit/perte maximaux, grecques et pièges.
tags: vibe-trading, options, payoff, grecques, volatilite
---

# Options et payoff

Cette fiche adapte les méthodes d’options de Vibe-Trading. Elle sert à
comprendre un montage, pas à coter ou exécuter un ordre. Les prix d’options
doivent être fournis et datés ; ne pas inventer de prime ni de volatilité
implicite.

## Décrire la structure

Lister chaque jambe : type (call ou put), sens (achat ou vente), quantité,
prix d’exercice, échéance, prime payée ou reçue, devise et multiplicateur.
Vérifier que toutes les jambes portent sur le même sous-jacent et la même
échéance si la comparaison l’exige.

## Payoff et points morts

- À l’échéance, calculer le gain de chaque jambe à partir du prix final et du
  prix d’exercice, puis retrancher la prime nette.
- Tracer ou décrire le payoff sur une plage de prix, mais chercher les points
  morts sur chaque intervalle entre les prix d’exercice et au-delà du dernier :
  un graphique trop étroit peut manquer un point mort.
- Profit et perte maximaux se lisent aux bornes et aux prix d’exercice, plus
  la pente à droite. Une vente de call découvert a une perte théoriquement
  illimitée ; une vente de put a une perte limitée au prix d’exercice mais
  élevée. Vérifier les appels de marge et le risque d’assignation.
- Comparer payoff à l’échéance et valeur théorique avant échéance. La
  différence est la valeur temps, sensible à la volatilité et au temps.

## Grecques et volatilité

Expliquer delta, gamma, thêta, vega et rhô avec leurs unités. Le delta indique
la sensibilité au sous-jacent, le gamma la courbure, le thêta l’écoulement du
temps, le vega la sensibilité à la volatilité, le rhô aux taux. Pour le
portefeuille, agréger les grecques pondérées par les quantités. Ne pas
présenter une grecque unique comme un risque complet.

Comparer la volatilité implicite à son historique : rang et percentile sur 52
semaines si les données existent. Une volatilité implicite élevée rend les
achats d’options chers et les ventes plus rémunératrices, sans supprimer le
risque de mouvement violent.

## Familles courantes

Call et put simples ; spreads verticaux ; straddle et strangle ; butterfly et
iron condor ; calendrier et diagonal ; ratio spreads ; couverture par put
protecteur, call couvert ou collar. Pour chaque famille : vue de marché,
prime nette, risque maximal, avantage et inconvénient, risque de volatilité
et de liquidité.

## Sortie attendue

Tableau des jambes, payoff, points morts, profit/perte maximaux, grecques,
scénarios de prix et de volatilité, risques d’assignation et de liquidité.
Rappeler qu’il s’agit d’un exercice pédagogique ou simulé, pas d’un conseil.
