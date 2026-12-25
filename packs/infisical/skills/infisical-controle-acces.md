---
name: infisical-controle-acces
title: Contrôle d’accès Infisical
description: Choisir les rôles, permissions granulaires et conditions d’accès Infisical, appliquer le moindre privilège aux identités machine et vérifier les droits sans exposer les valeurs.
---
# Contrôle d’accès Infisical

## Rôles intégrés

- Rôles d’organisation : administrateur, membre, sans accès ou personnalisé.
- Rôles de projet : administrateur, membre, lecteur, sans accès, opérateur cryptographique ou personnalisé.
- Préférer un rôle intégré avant de créer un rôle personnalisé : un rôle personnalisé devient une charge de maintenance quand de nouveaux sujets apparaissent.
- Le rôle sans accès garde une personne dans le projet sans lui donner de droit, utile en attente d’habilitation.
- Réserver les rôles d’administration à un petit nombre de comptes protégés par une authentification forte.

## Permissions granulaires sur les secrets

- La permission de lecture historique donne à la fois la description et la valeur d’un secret.
- La permission de description seule permet de voir qu’un secret existe et ses métadonnées, sans lire sa valeur.
- La permission de lecture de valeur permet de lire uniquement la valeur.
- Pour un audit ou un contrôle de complétude, accorder la description sans la lecture de valeur.
- Pour une identité machine de synchronisation ou de livraison, accorder la lecture de valeur uniquement sur le projet, l’environnement et le dossier utiles, avec une permission d’écriture absente si possible.
- Séparer la lecture des valeurs de la gestion des secrets, des dossiers et des identités.

## Identités machine et conditions

- Créer une identité par service, par environnement et par usage ; ne pas mutualiser entre production et développement.
- Restreindre l’accès au projet et au chemin minimum.
- Utiliser les conditions d’accès ou de rôle quand elles sont disponibles dans l’édition pour limiter un jeton, une IP ou un contexte.
- Renouveler et révoquer les identifiants selon une procédure écrite.
- Vérifier après création qu’un appel refusé l’est réellement, sans contournement par un autre rôle ou un autre chemin.

## Journalisation et revue

- Consulter les journaux d’audit pour vérifier les lectures de secrets, les changements de rôles et les créations d’identités.
- Ne jamais journaliser les valeurs de secrets, les jetons ou les en-têtes d’autorisation.
- Revoir périodiquement les accès et retirer ceux qui ne sont plus nécessaires.
- Documenter qui peut lire quoi et pourquoi, sans écrire de valeur de secret dans la documentation.

## Limites de licence

- Les rôles personnalisés, les conditions avancées, les journaux d’audit étendus, la fédération d’identité et certaines fonctions de conformité dépendent de l’édition Infisical.
- Vérifier la matrice officielle des fonctions et la licence applicable avant de choisir une architecture.
- Un refus de permission doit être traité comme un résultat normal : vérifier le rôle, le périmètre et le jeton, sans élargir les droits par défaut.
