---
name: infisical-api
title: API Infisical et synchronisation
description: Utiliser l’API v4 d’Infisical avec une identité machine Universal Auth pour lister ou lire des secrets, choisir entre CLI et API, et synchroniser vers un pool de clés NEXUS-01 sans fuite de valeur.
---
# API Infisical et synchronisation

## Choisir entre CLI et API

- Mode simple : la CLI Infisical déjà connectée exporte les secrets en JSON sans stocker de secret client supplémentaire dans NEXUS-01.
- Mode avancé : l’API v4 avec une identité machine Universal Auth convient quand la CLI n’est pas installée ou quand un contrôle réseau direct est nécessaire.
- Dans les deux cas, la synchronisation NEXUS-01 est manuelle et ciblée : projet, environnement, dossier et noms de secrets choisis.
- Infisical devient la source de gestion ; NEXUS-01 conserve sa rotation existante sur les réponses 401 ou 429.

## Authentification API

- Créer une identité machine Universal Auth dédiée avec accès en lecture seule au projet concerné.
- Échanger l’identifiant client et le secret client contre un jeton d’accès via le point d’entrée d’authentification Universal Auth.
- Envoyer ensuite le jeton dans l’en-tête d’autorisation de type porteur.
- Ne jamais placer le jeton dans l’URL, un paramètre de requête ou un journal.
- Limiter la durée de vie du jeton et le renouveler seulement au besoin.

## Lecture des secrets

- Lister les secrets avec le point d’entrée v4 et les paramètres de projet, d’environnement et de chemin.
- Demander le strict nécessaire et éviter la récursion inutile.
- Vérifier la taille et le format de la réponse avant de l’analyser.
- Masquer les valeurs dans toute erreur, trace ou réponse d’interface ; ne renvoyer que des noms, des compteurs et des indices masqués.
- Ne pas suivre de redirection vers un hôte non fiable et vérifier les erreurs HTTP sans afficher le corps brut.

## Synchronisation vers les pools de clés

- Côté NEXUS-01, la configuration Infisical est un artefact scellé séparé ; elle n’est ni dans les réglages ni dans le fichier de secrets du coffre.
- La synchronisation ajoute les secrets choisis au pool de clés chiffré du modèle ciblé, avec un libellé qui rappelle le nom du secret.
- Elle n’écrit jamais dans la clé API principale, dans les fournisseurs, dans les serveurs MCP ni dans le coffre.
- Les doublons, clés refusées, plafonds et clés ajoutées sont résumés par des compteurs et des indices masqués.
- Les clés ajoutées restent soumises à la rotation et aux états du pool existant.

## Limites de licence

- L’API et les fonctions d’automatisation disponibles dépendent de l’édition Infisical et de la licence applicable.
- Les fonctions Enterprise ne sont pas acquises par l’auto-hébergement Communautaire.
- Vérifier la documentation officielle avant de s’appuyer sur une fonction de conformité, de rotation ou de synchronisation avancée.
