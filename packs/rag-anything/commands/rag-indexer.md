---
name: rag-indexer
title: /rag-indexer
description: Préparer l’indexation locale d’un document ou d’un dossier en blocs typés et épingler les sources, sans parseur externe ni service cloud.
---

Demande de l’utilisateur : {{prompt}}

Utilise `skill_read` pour lire les compétences `methode-rag-anything` et
`rag-contenu-multimodal`.

Aide l’utilisateur à préparer l’indexation locale du document ou du dossier
demandé : vérifier le dossier autorisé, nommer les fichiers, repérer les
formats pris en charge et signaler ceux qui manquent. Décris les blocs
typés attendus (texte, image, tableau, équation) avec page et légende quand
elles existent, puis la commande d’index déjà présente à utiliser. Rappelle
que la conversion et l’OCR restent locaux, que les secrets sont masqués et
qu’aucun fichier brut ne part sans accord. Ne crée aucun nouveau parseur,
aucun outil, aucun onglet et aucune modification de l’auto-évolution.
