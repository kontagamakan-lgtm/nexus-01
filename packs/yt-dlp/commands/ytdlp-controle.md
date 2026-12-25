---
name: ytdlp-controle
description: Dresser une checklist de contrôle après un téléchargement ou une récupération de sous-titres (fichier, nom, dossier Medias, note source, miniature, audit).
---
# Commande /ytdlp-controle

Demande à traiter : {{prompt}}

## Démarche

1. Lire avec `skill_read` la compétence `ytdlp-controler-fichiers`.
2. Demander à l’utilisateur le résultat affiché par la carte : nom du fichier,
   chemin relatif, taille, titre, langue des sous-titres et statut de la note.
3. Vérifier que le fichier est bien dans `Medias` du dossier autorisé et que
   son nom est nettoyé.
4. Vérifier les plafonds : 1 Go, 2 heures, 5 éléments de playlist, miniature
   jpg, png ou webp de taille bornée si elle est présente.
5. Pour l’audio, rappeler que la transcription locale Hex reste dans le
   dossier autorisé et qu’aucun envoi cloud n’est fait.
6. Pour les sous-titres, vérifier que la note source contient titre, URL,
   date, langue, type manuel ou automatique et texte nettoyé.
7. Ne modifier aucun fichier et ne relancer aucun téléchargement.

## Format attendu

- **Contrôles réussis** : liste courte avec valeurs observées.
- **Anomalies** : fichier hors dossier, nom suspect, taille dépassée, note
  absente ou miniature non conforme.
- **Suite proposée** : action manuelle dans la carte ou l’assistant.
- **Mention** : « aucun fichier modifié ».
