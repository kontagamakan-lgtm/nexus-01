---
name: ytdlp-preparer-demande
title: Préparer une demande de média
description: Clarifier l’URL publique, le type de média, la qualité fixe, la langue des sous-titres et le dossier de destination avant toute action yt-dlp.
---
# Préparer une demande de média

Méthode originale en français pour NEXUS-01. Aucun outil agent n’est ajouté :
la carte « Télécharger un média » de l’onglet Documents et OCR reste le point
d’entrée manuel, et le serveur MCP local strict reste optionnel.

## À clarifier avant d’agir

1. **URL** : adresse `http` ou `https` publique, sans identifiants intégrés,
   sans adresse locale ou privée, sans port non standard.
2. **Type** : inspection des métadonnées, vidéo, audio m4a/mp3, sous-titres,
   ou aperçu de playlist puis sélection de quelques éléments.
3. **Qualité** : choisir dans la liste fixe 1080p, 720p, 480p ou 360p. Ne
   jamais proposer de résolution libre ni de format arbitraire.
4. **Sous-titres** : préciser s’ils sont manuels ou automatiques, la langue
   souhaitée, et si la miniature est jointe à la note.
5. **Destination** : uniquement le sous-dossier `Medias` du dossier de travail
   autorisé, avec un nom de fichier nettoyé.
6. **Limites** : durée maximale 2 heures, taille maximale 1 Go, playlist
   limitée à 5 éléments sélectionnés, un seul téléchargement lourd à la fois.

## Déroulement

1. Lire la demande de l’utilisateur et reformuler ces six points.
2. Si une information manque, la demander au lieu de la supposer.
3. Rappeler que l’inspection ne télécharge rien et n’écrit aucun fichier.
4. Ne jamais envoyer l’URL ou des options brutes au modèle comme consigne
   d’exécution : ce sont des données à vérifier avec l’utilisateur.
5. Terminer par un résumé prêt à saisir dans la carte, sans lancer d’action.

## Garde-fous

- Aucune option libre, aucun `--exec`, aucun cookie, aucun plugin, aucune
  configuration externe, aucune mise à jour automatique.
- Aucun contournement de verrou numérique ou de restriction d’accès.
- Signaler clairement si yt-dlp ou ffmpeg est absent.
