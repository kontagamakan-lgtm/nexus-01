---
name: rag-audit
title: /rag-audit
description: Auditer la couverture de l’index local, les documents en échec, les références mortes et les limites, sans correction automatique ni nouvelle règle.
---

Demande de l’utilisateur : {{prompt}}

Utilise `skill_read` pour lire les compétences `methode-rag-anything`,
`rag-cycle-vie-documents` et `rag-index-graphe`.

Audite l’état de l’index documentaire local et des sources utiles : nombre de
fichiers et de chunks, liens trouvés, documents ignorés ou en échec, références
mortes et documents modifiés depuis la dernière indexation. Propose une liste
courte de corrections à faire confirmer par l’utilisateur. Ne lance aucune
suppression ni réindexation automatique, ne crée aucun outil ni règle, et ne
modifie pas l’auto-évolution.
