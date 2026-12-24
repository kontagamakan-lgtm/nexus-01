---
name: portefeuille-et-correlation
title: Portefeuille et corrélation : voir les paris qui se ressemblent
description: À utiliser pour analyser plusieurs positions simulées ou un portefeuille fourni. Regroupe les expositions corrélées, mesure la concentration, teste des scénarios communs et évite de compter dix lignes comme dix paris indépendants.
tags: autohedge, portefeuille, correlation, concentration, exposition
---

# Portefeuille et corrélation

AutoHedge insiste sur la corrélation et sur l’exposition agrégée. Cette fiche
sert à lire un portefeuille fourni ou un ensemble de décisions simulées, sans
se connecter à un courtier ni modifier une position réelle.

## Démarche

1. **Inventaire** : lister chaque ligne ou décision simulée avec actif, sens,
   taille en devise, poids, secteur, pays, devise, échéance et facteur
   principal. Convertir dans une devise commune si les taux sont fournis.
2. **Cartographier les expositions** : regrouper par thème, secteur, indice,
   matière première, taux, devise ou réseau. Calculer la part de chaque
   groupe. Deux actifs différents peuvent porter le même pari.
3. **Mesurer la corrélation** : utiliser des rendements comparables sur une
   fenêtre explicite. Distinguer corrélation globale et corrélation en stress,
   qui augmente souvent. Une corrélation élevée n’est pas une preuve de cause
   commune, mais elle suffit à alerter sur la concentration.
4. **Lire les queues** : examiner les jours de forte baisse, pas seulement la
   moyenne. Un groupe peut sembler diversifié les jours calmes et tomber
   ensemble lors d’un choc.
5. **Simuler des scénarios** : choc sectoriel, choc de devise, baisse de
   liquidité, hausse des taux ou stress systémique. Pour chaque scénario,
   estimer l’impact agrégé et nommer les hypothèses.
6. **Vérifier le budget de risque** : additionner les pertes stressées par
   scénario. Si le total dépasse la limite fixée par l’utilisateur, proposer
   de réduire ou de sortir de la simulation, sans exécuter.

## Indicateurs utiles

- Poids de la première ligne, des cinq premières lignes et de chaque groupe.
- Part des positions corrélées au facteur dominant.
- Nombre de paris indépendants estimés, présenté avec prudence.
- Contribution au risque de chaque position, si les données le permettent.
- Liquidité agrégée : combien de temps pour réduire l’exposition sans heurter
  le marché.

## Limites

- Les corrélations passées ne restent pas stables. Une corrélation calculée sur
  trop peu de points est fragile.
- Les expositions nettes masquent parfois une exposition brute plus grande.
- Un portefeuille peut être concentré par la devise de cotation sans que les
  lignes semblent liées.
- Ne pas produire de recommandation d’allocation personnalisée.

## Sortie attendue

Tableau des expositions regroupées, matrice ou paires corrélées principales,
concentration, scénarios de stress avec impact simulé, conflits avec les
limites et données manquantes. Rappeler qu’il s’agit d’une lecture de
simulation, pas d’un ordre ni d’un conseil financier.
