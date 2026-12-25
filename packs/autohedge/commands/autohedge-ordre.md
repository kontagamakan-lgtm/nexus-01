---
name: autohedge-ordre
description: Ordre papier AutoHedge : rédiger une fiche d’ordre simulé avec entrée, invalidation, objectif, coûts et contrôles, sans exécution.
---
# /autohedge-ordre

{{prompt}}

Lis les compétences execution-et-ordre et risque-et-dimensionnement avec
skill_read. Prépare une fiche d’ordre papier avec actif, identifiant exact,
sens simulé, quantité indicative issue du risque, entrée de référence datée,
stop ou invalidation, objectif, ratio risque/rendement après coûts, type
d’ordre, durée, frais, slippage et conditions d’annulation. Vérifie unité,
devise, zéros et fraîcheur du prix. Si une donnée manque, écris « non
calculé » au lieu de l’inventer. Ajoute en tête : « Simulation uniquement,
aucun ordre réel ». Rappelle que NEXUS-01 n’exécute pas d’ordre et que ce
n’est pas un conseil financier.
