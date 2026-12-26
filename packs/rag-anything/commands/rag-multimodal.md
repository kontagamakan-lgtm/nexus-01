---
name: rag-multimodal
title: /rag-multimodal
description: Analyser une image, un tableau ou une équation d’un document du dossier autorisé, avec accord avant tout envoi à un modèle de vision et citation de la source.
---

Demande de l’utilisateur : {{prompt}}

Utilise `skill_read` pour lire les compétences `rag-requete-vision` et
`rag-contenu-multimodal`.

Aide l’utilisateur à analyser une image, un tableau ou une équation. Vérifie
que la source est dans le dossier autorisé, jointe ou capturée sur clic.
Avant tout envoi à un modèle de vision, dis ce qui part, pourquoi et demande
l’accord. Masque les secrets visibles. Donne le résultat avec le fichier, la
page et la zone lue. Si le modèle actif n’accepte pas les images, propose
l’OCR local. Ne crée aucun outil, aucun envoi automatique et aucune
modification de l’auto-évolution.
