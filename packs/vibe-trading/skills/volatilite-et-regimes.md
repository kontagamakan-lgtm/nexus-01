---
name: volatilite-et-regimes
title: Volatilité et régimes : percentiles, GARCH et changements de corrélation
description: À utiliser pour analyser un régime de volatilité ou de corrélation. Distingue volatilité réalisée, implicite et prévision conditionnelle, avec limites et scénarios.
tags: vibe-trading, volatilite, regimes, garch, correlation
---

# Volatilité et régimes

Cette fiche adapte les méthodes de volatilité et de régimes de Vibe-Trading.
La volatilité n’est pas une direction : une volatilité basse peut précéder une
expansion ou rester basse longtemps.

## Mesures

- **Volatilité historique** : écart-type des rendements sur une fenêtre, à
  annualiser selon la fréquence (environ 252 jours pour les actions, 365 pour
  les actifs ouverts sept jours sur sept). Préciser la fenêtre et les données
  manquantes.
- **Percentile de volatilité** : position de la volatilité actuelle dans ses
  observations passées. Définir la fenêtre, la date de départ et ce qui se
  passe avant que la fenêtre soit pleine.
- **Volatilité implicite** : rang et percentile par rapport aux 52 dernières
  semaines. Une volatilité implicite élevée signifie des options plus chères,
  pas un mouvement garanti.
- **GARCH** : mesurer le regroupement des chocs et la persistance. Vérifier
  alpha + bêta, la volatilité de long terme et la stabilité des paramètres.
  Si la persistance dépasse 1 ou si le modèle ne converge pas, ne pas
  l’utiliser pour une extrapolation.
- **Régimes de corrélation** : comparer les corrélations sur plusieurs
  fenêtres et pendant les épisodes de baisse. Les corrélations estimées en
  marché calme peuvent sous-estimer le risque commun en crise.

## Usage prudent

Un régime bas peut inciter à ne pas confondre « calme » et « safe ». Un régime
haut peut être un point de départ de stress, pas une prédiction de rebond. Pour
une stratégie de retour à la moyenne de volatilité, tester séparément la
direction, le délai, les coûts et les périodes de rupture.

Signaler les changements de politique, les sauts de prix, les données
intrajournalières manquantes et les actifs peu liquides. Ne pas comparer une
volatilité annualisée calculée sur des fréquences différentes sans le dire.

## Sortie attendue

Tableau des mesures avec fenêtre et source, régime actuel qualitatif, scénarios
de hausse, de stabilité et de baisse de volatilité, impact sur les positions
et les options, limites. Aucun conseil d’achat ou de vente.
