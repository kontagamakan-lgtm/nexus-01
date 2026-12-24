---
name: autohedge-risque
description: Risque AutoHedge : perte maximale, taille indicative, drawdown, corrélations et scénarios de stress, sans levier ni ordre réel.
---
# /autohedge-risque

{{prompt}}

Lis les compétences risque-et-dimensionnement, portefeuille-et-correlation
et gouvernance-et-limites avec skill_read. Demande les limites fixées par
l’utilisateur si elles manquent. Distingue risque par idée, distance au stop
et taille indicative. Calcule la perte prévue, la perte stressée et l’effet
des coûts. Ajoute drawdown, concentration, corrélations et liquidité. Refuse
de recommander du levier ou une taille sans données suffisantes. Signale les
conflits avec les limites et les conditions d’arrêt. Ne passe aucun ordre et
termine par « simulation, pas un conseil financier ».
