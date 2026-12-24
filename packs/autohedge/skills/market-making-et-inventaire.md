---
name: market-making-et-inventaire
title: Tenue de marché et inventaire : comprendre le spread sans coter en réel
description: À utiliser pour étudier ou simuler une tenue de marché. Explique spread, inventaire, taille, exposition maximale, sélection adverse et coûts, sur historique fourni uniquement et sans cotation réelle.
tags: autohedge, market-making, inventaire, liquidite, simulation
---

# Tenue de marché et inventaire

AutoHedge contient un exemple de tenue de marché avec simulation d’ordres,
suivi d’inventaire et journal CSV. Cette fiche en reprend les concepts pour
une analyse ou une simulation hors ligne. Elle ne place aucune cotation,
aucun ordre et ne se connecte à aucune plateforme.

## Concepts essentiels

- **Spread** : écart entre le meilleur prix acheteur et le meilleur prix
  vendeur. Le teneur de marché cherche à gagner ce spread, mais paie des frais,
  du slippage et subit des mouvements de prix.
- **Inventaire** : quantité d’actif détenue. Acheter et vendre en alternance
  peut équilibrer le stock, mais une tendance forte accumule l’actif perdant.
- **Taille de cotation** : plafonnée par le capital, la liquidité et
  l’exposition maximale. Un plafond d’exposition par actif est une limite,
  pas une cible à atteindre.
- **Sélection adverse** : les contreparties les mieux informées frappent la
  cotation au mauvais moment. Le spread apparent peut être une compensation
  insuffisante pour ce risque.
- **Latence et annulation** : en réel, un délai de réaction change le prix
  obtenu. Un simulateur qui ignore ce délai surestime le résultat.
- **Repli du marché** : en stress, la volatilité monte, le spread s’élargit
  et la profondeur baisse. Un réglage calibré sur un marché calme peut échouer.

## Simulation hors ligne

Si l’utilisateur fournit un historique avec prix, volume et éventuellement
carnet d’ordres :

1. Décrire les hypothèses de remplissage : ordre touché ou traversé, file
   d’attente, annulation, latence, frais.
2. Simuler achat et vente autour d’un prix de référence avec un spread
   explicite. Ne pas supposer que les deux côtés sont toujours exécutés.
3. Suivre l’inventaire après chaque événement, la valeur totale, le prix
   moyen d’entrée et la perte latente.
4. Appliquer un plafond d’exposition et un seuil de réduction d’inventaire.
5. Comparer le résultat à une absence de cotation et signaler les périodes
   où le marché est trop fin pour absorber la taille.

## Limites

Une simulation sur données historiques ne prouve pas la rentabilité. Les
données « meilleur bid/ask » reconstituées à partir d’un dernier prix ne sont
pas un vrai carnet. Un prix de repli inventé doit être refusé : mieux vaut
arrêter la simulation que fabriquer une cotation.

## Sortie attendue

Rapport avec hypothèses, paramètres, inventaire maximal observé, coûts,
résultat simulé, scénarios défavorables et limites. Conclure par « étude
conceptuelle ou simulation hors ligne, sans cotation ni ordre réel ».
