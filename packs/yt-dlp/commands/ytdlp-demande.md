---
name: ytdlp-demande
description: Préparer une demande complète de téléchargement de média (URL publique, type, qualité fixe, sous-titres, destination, droits) avant de l’envoyer à la carte yt-dlp.
---
# Commande /ytdlp-demande

Demande à traiter : {{prompt}}

## Démarche

1. Lire avec `skill_read` les compétences `ytdlp-preparer-demande`,
   `ytdlp-verifier-droits` et `ytdlp-choisir-qualite`.
2. Extraire l’URL publique `http` ou `https` et vérifier qu’elle n’est ni
   locale, ni privée, ni avec identifiants intégrés.
3. Identifier le type voulu : inspection des métadonnées, vidéo, audio m4a ou
   mp3, sous-titres manuels ou automatiques, ou playlist à sélectionner.
4. Fixer la qualité dans la liste 1080p, 720p, 480p ou 360p ; pour l’audio,
   limiter le format à m4a ou mp3.
5. Vérifier les droits et l’usage prévu ; en cas de doute, demander une
   confirmation ou refuser le contournement.
6. Rappeler la destination `Medias` du dossier autorisé et les plafonds
   (2 heures, 1 Go, 5 éléments de playlist, un seul téléchargement lourd).
7. Ne rien télécharger : produire seulement la fiche prête à saisir dans la
   carte, avec les informations de source à conserver.

## Format attendu

- URL validée et type choisi.
- Qualité ou format audio dans la liste fixe.
- Langue et type de sous-titres si besoin, miniature oui ou non.
- Droits et réserves.
- Mention explicite : « aucun fichier modifié, aucune action lancée ».
