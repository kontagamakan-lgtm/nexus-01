---
name: ytdlp-choisir-qualite
title: Choisir une qualité fixe
description: Choisir parmi 1080p, 720p, 480p ou 360p, arbitrer taille et durée, et comprendre le mode dégradé sans ffmpeg pour l’audio.
---
# Choisir une qualité fixe

Méthode originale en français pour NEXUS-01. Les qualités ne sont jamais
libres : la carte et le serveur MCP local n’acceptent que la liste fixe.

## Liste fixe des qualités vidéo

- **1080p** : full HD, à réserver aux archives courtes et réseaux rapides.
- **720p** : bon compromis par défaut pour une vidéo lisible.
- **480p** : utile pour un tutoriel, une démonstration ou un petit écran.
- **360p** : fichier léger, priorité au texte et à la voix.

## Arbitrer taille et durée

1. Lancer d’abord l’inspection : elle affiche titre, auteur, durée, formats
   disponibles, sous-titres et taille estimée, sans rien écrire.
2. Refuser une durée supérieure à 2 heures ou une taille estimée supérieure
   à 1 Go ; ces plafonds sont appliqués par l’adaptateur.
3. Si la taille estimée est proche du plafond, descendre d’un cran de qualité.
4. Pour un besoin audio seul, choisir m4a ou mp3 : ffmpeg et ffprobe sont
   obligatoires, puis la transcription locale passe par Hex.

## Mode dégradé sans ffmpeg

- Sans ffmpeg/ffprobe, un téléchargement vidéo simple reste possible dans la
  qualité fixe choisie, avec un seul flux progressif.
- La fusion vidéo+audio et l’extraction audio m4a/mp3 sont indisponibles :
  proposer d’installer ffmpeg depuis l’assistant des outils externes.
- Les sous-titres et leur conversion Markdown fonctionnent sans ffmpeg.

## Garde-fous

- Ne jamais proposer de format, de codec ou de résolution hors liste.
- Ne pas promettre une qualité supérieure à celle disponible dans les
  formats inspectés.
- Signaler clairement quand le mode dégradé s’applique.
