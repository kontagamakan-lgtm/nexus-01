---
name: rag-requete-vision
title: Requête avec vision : images, tableaux et équations
description: Analyser une image, un tableau ou une équation avec un modèle de vision, seulement sur accord et sur des fichiers du dossier autorisé. Secrets masqués, citations conservées, aucun envoi automatique.
tags: rag-anything, vision, image, tableau, equation, vlm, consentement
---

# Requête avec vision : images, tableaux et équations

RAG-Anything peut joindre des images aux extraits et les envoyer à un modèle
de vision. Reprends cette idée avec accord explicite et preuves.

## Règles

1. **Accord d’abord** : dire quelle image part chez le fournisseur, pourquoi
   et pour quelle question. Sans accord, ne pas envoyer le fichier.
2. **Dossier autorisé** : l’image doit venir du dossier autorisé, d’une
   capture Snow Shot sur clic ou d’une pièce jointe fournie par
   l’utilisateur.
3. **Masquage** : masquer les secrets visibles dans le texte ou l’image avant
   l’envoi. Ne jamais joindre une clé d’API, un mot de passe ou un jeton.
4. **Question précise** : demander ce qui est cherché dans l’image, par
   exemple une valeur, une légende, un tableau ou une formule.
5. **Citation** : nommer le fichier, la page et la zone lue. Si le modèle ne
   voit pas assez clair, le dire sans inventer.

## Tableaux et équations

Un tableau se traite comme du texte structuré : garder les en-têtes et les
lignes, puis répondre avec la ligne citée. Une équation se garde en LaTeX et
se lit avec sa légende. Un résultat de calcul se vérifie avant de le donner.

## Limites

Aucun modèle de vision local n’est imposé. Si le modèle actif n’accepte pas
les images, le dire et proposer l’OCR local. Aucun envoi automatique, aucune
analyse continue d’écran, aucun nouvel outil agent.
