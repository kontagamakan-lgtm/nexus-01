---
name: compagnon-ecran
title: /compagnon-ecran
description: Analyser uniquement un écran, une image ou un document joint ou capturé sur clic, avec masquage des secrets et sans caméra ni capture automatique.
---

Demande de l’utilisateur : {{prompt}}

Utilise `skill_read` pour lire les compétences `methode-open-llm-vtuber` et
`compagnon-perception`.

Avant d’analyser, demande ce que l’utilisateur cherche à vérifier et vérifie
qu’une pièce jointe, une capture ou un document est fourni. Décris d’abord ce
qui est réellement lisible, distingue le texte extrait par OCR des zones
incertaines, puis réponds à la demande. Si une capture contient des clés, des
mots de passe, des messages privés ou des données sans rapport, signale-le et
masque-les.

N’utilise ni caméra, ni capture automatique, ni service cloud. Ne prétends pas
voir ce qui n’est pas fourni. Si la lecture échoue, dis-le et propose une autre
méthode locale. Ne crée aucun outil, onglet, scénario ni modification de
l’auto-évolution.
