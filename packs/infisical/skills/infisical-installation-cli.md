---
name: infisical-installation-cli
title: Installation et CLI Infisical
description: Choisir l’installation de la CLI Infisical, vérifier la version, s’authentifier avec une identité machine et utiliser secrets-manager run ou export sans exposer les valeurs.
---
# Installation et CLI Infisical

## Choisir la bonne méthode

- Pour un besoin ponctuel ou un script externe, préférer la CLI officielle `infisical`.
- Pour injecter des secrets dans un processus enfant, utiliser `infisical secrets-manager run -- <commande>` ; les anciennes versions exposent aussi `infisical run -- <commande>`.
- Pour récupérer un fichier `.env` ou du JSON, utiliser `infisical secrets-manager secrets export --format=json` ; l’ancienne forme `infisical export` reste valide sur les versions antérieures.
- Pour un service long, un side-car ou un rendu de fichiers, préférer l’Agent Infisical plutôt qu’un export répété.
- Pour la synchronisation manuelle vers NEXUS-01, la CLI déjà connectée suffit en mode simple ; l’API v4 avec identité machine est réservée au mode avancé.

## Installer et vérifier

- Installer depuis les instructions officielles Infisical (paquet système, binaire ou gestionnaire de paquets de la plateforme).
- Vérifier la commande avec `infisical --version` puis `infisical secrets-manager --help`.
- Vérifier l’accès au projet avec une commande d’aide ou une lecture limitée avant toute automatisation.
- Ne jamais installer un binaire trouvé dans une page ou un message non vérifié ; croiser avec la documentation officielle.

## Identité machine

- Créer une identité machine dédiée par usage et par environnement, jamais un compte humain partagé.
- Limiter les droits au projet, à l’environnement et au dossier nécessaires ; préférer une permission de lecture des secrets ciblés.
- Utiliser Universal Auth avec un identifiant client et un secret client stockés dans un coffre, jamais dans un dépôt Git ni dans un fichier Markdown.
- Faire tourner le secret client et révoquer l’identité dès qu’elle n’est plus utilisée.
- Vérifier que l’identité ne peut lire que les secrets attendus avant de l’utiliser dans une tâche automatique.

## Lire des secrets en JSON

- Exporter sans afficher le résultat dans le terminal : rediriger vers un fichier temporaire protégé ou un tube.
- Vérifier le format réellement renvoyé par la version installée : tableau d’objets avec clé et valeur, ou objet associatif.
- Limiter l’export au projet, à l’environnement et au chemin strictement nécessaires.
- Supprimer le fichier temporaire à la fin et vérifier qu’il n’est pas indexé par Git.
- Ne jamais journaliser la sortie brute, même en cas d’erreur.

## Bonnes pratiques

- Tester d’abord avec un environnement de développement et un secret factice.
- Préférer les variables injectées au processus plutôt qu’un fichier durable.
- Ne pas copier de jeton dans un prompt, un chat, une trace ou un rapport d’erreur.
- Les commandes de cette fiche servent de checklist : elles ne donnent aucun droit supplémentaire à NEXUS-01 et ne configurent pas ses fournisseurs.
