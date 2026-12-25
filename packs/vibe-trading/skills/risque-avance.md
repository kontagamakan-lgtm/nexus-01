---
name: risque-avance
title: Risque avancé : VaR, CVaR, queues, drawdowns et stress
description: À utiliser pour une analyse de risque approfondie à partir de rendements ou de poids fournis. Couvre VaR historique, paramétrique et simulée, CVaR, GPD, drawdowns, concentration et scénarios.
tags: vibe-trading, risque, var, cvar, stress, drawdown
---

# Risque avancé

Cette fiche complète les bases de risque d’AutoHedge avec des méthodes
avancées de Vibe-Trading. Elle travaille sur des séries et des poids fournis.
Aucun calcul ne doit être présenté comme une prévision certaine.

## Convention de signe

Dans les calculs, une perte est positive : VaR 0,03 signifie une perte de 3 %.
Ne pas découper le signe au milieu d’un calcul. Si une présentation utilise un
signe négatif, le faire une seule fois à l’affichage, jamais dans les
opérations. Une VaR ou un CVaR peuvent être négatifs si la queue observée ne
contient aucun perdant ; ne pas les forcer à zéro.

## Mesures

- **VaR historique** : quantile des rendements passés, sans hypothèse de loi.
  Préciser horizon, fréquence, intervalle de confiance et taille d’échantillon.
- **VaR paramétrique** : suppose une distribution normale. Elle peut
  sous-estimer les queues épaisses au-delà de 95 %, mais peut aussi être plus
  élevée à 95 % à cause de l’écart-type. Donner les deux méthodes au lieu de
  croire qu’une est toujours conservatrice.
- **VaR Monte-Carlo** : simuler avec une graine notée, un nombre de tirages et
  des hypothèses explicites. Comparer avec l’historique.
- **CVaR / perte attendue** : moyenne des pertes au-delà du seuil. Par
  construction, le CVaR est supérieur ou égal à la VaR au même seuil.
- **Drawdowns** : identifier sommet, creux, récupération ou absence de
  récupération, durée et profondeur. Une série de rendements à poids constants
  n’est pas une courbe de valeur nette réelle : le dire.
- **Concentration et corrélation** : poids bruts, poids net, nombre effectif
  de paris, corrélations par paires. En crise, les corrélations montent et la
  diversification peut disparaître.
- **Queues** : skewness, kurtosis et modèle de dépassements (GPD) si
  l’échantillon est suffisant. Donner l’erreur standard de la forme et éviter
  de qualifier une queue d’épaisse sur du bruit d’estimation.

## Stress et limites

Tester au moins trois scénarios historiques décrits et deux scénarios
hypothétiques (taux, liquidité, crédit, conflit). Appliquer les chocs aux
positions et comparer aux limites fixées par l’utilisateur. Signaler les
données manquantes, les périodes courtes, les hypothèses de corrélation et les
instruments difficiles à liquider. Rappeler que le risque mesuré n’est pas le
risque maximal possible.

## Sortie attendue

Tableau des mesures avec méthode et hypothèses ; stress tests ; drawdowns
observés ; limites et angles morts. Conclusion prudente, sans levier ni
exécution réelle.
