---
name: autohedge-journal
description: Journal AutoHedge : auditer une simulation ou un journal de décisions, calculer les mesures utiles et tirer un post-mortem sans modifier les données.
---
# /autohedge-journal

{{prompt}}

Lis les compétences simulation-et-journal, post-mortem-et-apprentissage et
donnees-et-sources avec skill_read. Analyse seulement le journal ou l’export
fourni. Vérifie période, source, coûts, lookahead, biais de survivance,
taille d’échantillon et cohérence des colonnes. Calcule les mesures utiles
avec leurs hypothèses : rendement, drawdown, nombre de décisions, coûts,
résultat après frais. Sépare processus et résultat. Classe les écarts en
donnée, thèse, risque, exécution, processus ou comportement. Propose un seul
test améliorable. Ne modifie ni ne réécris aucun journal. Rappelle que les
performances passées ne garantissent rien.
