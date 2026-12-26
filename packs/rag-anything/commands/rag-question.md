---
name: rag-question
title: /rag-question
description: Répondre à une question à partir des documents indexés et des preuves locales, avec mode de requête choisi et citation du fichier et de la page.
---

Demande de l’utilisateur : {{prompt}}

Utilise `skill_read` pour lire les compétences `methode-rag-anything` et
`rag-requete-hybride`.

Réponds à la question à partir des documents indexés du dossier autorisé, de
la mémoire projet et du cerveau si la recherche le demande. Choisis le mode
utile (local, global, hybride, naïve, mixte ou direct) et explique-le en une
phrase. Cite chaque preuve par son fichier et sa page ou son chunk. Si les
sources se contredisent, montre les deux. Si rien n’est trouvé, dis-le sans
inventer. Ne crée aucun outil, aucune règle et aucune modification de
l’auto-évolution.
