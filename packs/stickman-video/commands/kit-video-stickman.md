---
name: kit-video-stickman
description: Préparer après validation le kit de publication d’une vidéo stickman : miniature ou prompt, cinq titres, description, tags, commentaire épinglé et checklist. Sortie texte seulement.
---

# Commande /kit-video-stickman

Prépare le kit de publication d’une vidéo stickman déjà validée, ou d’un brouillon si
la demande est précoce :

{{prompt}}

Utilise `miniatures-publication-video` et `audio-licences-video` si elles sont
importées.

Livre cinq éléments en texte :

1. **Miniature** : composition choisie parmi T01 à T20, prompt d’image complet, format
   16:9 paysage (1280 × 720 ou 16:9 supporté), texte lisible sur mobile. Signale
   l’image comme bloquée si aucun outil d’image n’est disponible ou autorisé ; ne
   présente jamais un prompt comme une image générée.
2. **Cinq titres** : cinq angles distincts, fidèles au contenu validé, sans chiffre,
   montant, année ni promesse inventés.
3. **Description et tags** : description prête à coller, tags pertinents, chapitres
   seulement si la timeline finale est vérifiée.
4. **Commentaire épinglé** : une question qui invite une vraie discussion, sans
   controverse fabriquée.
5. **Checklist avant publication** : miniature, fidélité, horodatages, licences image,
   musique et effets ; chaque point `vérifié`, `en attente` ou `non applicable`.

Règles : sortie texte seulement ; aucune publication, aucun téléversement et aucun
achat ; aucun crédit ni lien inventé ; un crédit de projet reste optionnel et séparé.
