---
name: rag-cycle-vie-documents
title: Cycle de vie : statut, cache, reprise et suppression
description: Suivre chaque document avec un statut clair, réutiliser un cache par empreinte de fichier, reprendre un traitement en échec et supprimer sur demande. Traitements par lots bornés, sans script ni tâche cachée.
tags: rag-anything, cycle-de-vie, statut, cache, reprise, suppression
---

# Cycle de vie : statut, cache, reprise et suppression

RAG-Anything suit un `doc_status` par document et réutilise un cache de
parsing. Voici la même discipline en local.

## Statuts

- `pending` : fichier repéré, pas encore traité.
- `processing` : lecture ou indexation en cours.
- `done` : texte et blocs enregistrés.
- `failed` : échec avec une raison courte.
- `skipped` : fichier trop gros, format non pris en charge ou déjà indexé.

## Cache et reprise

1. Calculer l’empreinte du fichier avec `fs_hash`. Elle évite de relire un
   document inchangé.
2. Après une mise à jour, retirer de l’index les entrées de l’ancien contenu
   avant d’ajouter le nouveau.
3. En cas d’échec, garder ce qui a déjà réussi et relancer seulement le
   document fautif.
4. Si un média local référencé par un bloc manque, refaire la lecture du
   document au lieu de garder une référence morte.
5. Traiter un lot borné à la fois, avec un journal court des succès, des
   ignorés et des échecs.

## Suppression

La suppression se demande avec l’accord de l’utilisateur. Elle retire le
document de l’index ou de la note concernée, jamais le fichier d’origine
sans demande distincte. Le journal d’audit garde une trace sans secret.
Aucune surveillance de dossier ni tâche cachée.
