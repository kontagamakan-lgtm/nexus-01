---
name: audit-extension-externe
title: Auditer une extension externe
description: Utiliser avant d’importer une compétence, un serveur MCP ou une extension tierce : grille de revue des permissions, dépendances, secrets, flux de données et actions irréversibles, en lecture seule.
tags: securite, audit, extension, mcp, permissions
related: redaction-competences
---

# Auditer une extension externe

Relire une compétence, un serveur MCP, un connecteur ou une extension de bureau avant son installation. La démarche par défaut est en lecture seule : ne pas installer de dépendance, exécuter le code du projet, se connecter, fournir d’identifiant ni relier le projet à un compte réel pendant la revue statique.

Cette grille complète l’audit déterministe de NEXUS, qui cherche caractères invisibles, secrets, scripts et formules d’injection. Elle ne le remplace pas et n’ajoute aucun outil.

## Quand l’utiliser

- Avant d’importer une compétence inconnue ou une extension externe.
- Avant d’ajouter un serveur MCP, un connecteur, un greffon ou une extension de bureau.
- Quand le projet manipule des fichiers, des identifiants, des sessions navigateur, des comptes externes, des requêtes réseau ou des suppressions.
- Quand une version, un binaire, une dépendance ou un installateur distant ne peut pas être vérifié indépendamment.

## Procédure

1. **Noter l’identité auditée.** Source exacte, révision ou version, licence, état de l’archive, dernière mise à jour utile et fichiers consultés. Indiquer les limites du périmètre.
2. **Lire tout le texte et les fichiers appelés.** Lire la compétence complète ou les instructions équivalentes et chaque fichier directement invoqué. Suivre les références vers scripts, hooks, manifestes, étapes d’installation, binaires, adresses distantes, variables d’environnement et ressources jointes.
3. **Inventorier les capacités.** Accès disque, exécution de commandes, accès réseau, contrôle du navigateur, actions sur des comptes, publication, messagerie, suppression, paiement, accès aux identifiants, persistance et mise à jour automatique.
4. **Tracer les données sensibles.** Suivre chaque donnée de sa source vers les stockages locaux, sous-processus, journaux, modèles, API, serveurs MCP, services d’analyse et autres destinations réseau. Une destination non documentée est une question ouverte, pas une preuve que la donnée reste locale.
5. **Contrôler les dépendances et la provenance.** Lire les manifestes, fichiers de verrouillage, scripts d’installation et origine des versions. Relever l’exécution distante non épinglée, les dépendances trop larges, les binaires opaques et les écarts entre source et artefact distribué.
6. **Séparer les constats.** Distinguer ce qui est confirmé, ce qui est un risque lié au contexte et ce qui reste sans réponse. Pour chaque constat important, citer un chemin de fichier, une ligne, un champ de configuration, une commande ou une documentation primaire.
7. **Proposer un test minimum.** Préparer un essai aux permissions minimales avec des données ou un compte jetable. Ne pas le lancer sans accord explicite de l’utilisateur.

## Tableaux attendus

**Capacités et permissions** : capacité observée, preuve, permission nécessaire, risque, action de réduction.

**Flux de données** : donnée, source, destination, stockage ou transmission, durée de conservation connue, preuve, question ouverte.

## Sortie

Commencer par l’identité auditée et un verdict :

- **Risque observé faible** : aucun problème matériel trouvé dans le périmètre relu. Ce n’est pas une garantie.
- **Revue requise** : un comportement, une provenance, une permission ou un flux de données important reste flou.
- **Risque observé élevé** : un comportement confirmé peut exposer des données sensibles, affaiblir la sécurité d’un compte ou de l’appareil, provoquer une action irréversible ou contourner un contrôle éclairé.

Présenter ensuite :

1. Périmètre et limites.
2. Tableau des capacités et permissions.
3. Tableau des flux de données.
4. Constats classés par gravité, avec preuve, impact et réduction possible.
5. Questions sans réponse.
6. Plan de test aux permissions minimales.

## Exemples

- **Compétence locale en lecture seule** : seul un fichier de méthode et des références Markdown, sans script, dépendance, identifiant ni consigne réseau. Noter la révision et les fichiers relus, indiquer « non observé dans le périmètre » pour les capacités de commande, réseau et identifiants, signaler une licence ou une provenance manquante, puis proposer un essai sur données jetables seulement si les questions restantes sont levées.
- **Serveur MCP avec jeton** : le serveur lit une variable de jeton et ses outils peuvent créer ou supprimer des enregistrements. Tracer le jeton et les destinations, classer suppression et écriture séparément de la lecture, exiger un compte de test aux droits minimaux et une confirmation au moment de l’action. Ne pas lancer le serveur avec des identifiants de production pendant la revue.

## Bonnes pratiques

- Préférer l’implémentation et la documentation primaire actuelle aux badges, captures, descriptions ou au nombre d’étoiles.
- Épingler les révisions et contrôler manifestes, fichiers de verrouillage, sommes et provenance.
- Utiliser données jetables, moindre privilège, écoute locale, essais à blanc, sauvegardes, confirmations et retour arrière quand c’est possible.
- Marquer explicitement ce qui reste inconnu et conserver la révision exacte relue.
- Ne pas qualifier un projet de sûr, malveillant, officiel ou conforme sans preuve.
- Ne pas exécuter de commande d’installation, de script distant, de binaire, d’action de compte ou de flux d’identifiants pendant la revue statique.

## Limites

- La revue statique ne prouve pas le comportement à l’exécution ni le contenu d’un service distant opaque.
- Un validateur vert, une fiche de place de marché, un nombre d’étoiles ou une installation réussie ne sont pas un certificat de sécurité.
- L’audit est limité par la révision publique et les fichiers consultables. Une politique absente ou une destination non documentée reste non résolue.
- La gravité dépend de la capacité, de l’exposition, du contrôle et de la réversibilité, pas de mots-clés.
- Si la revue demande de vrais identifiants, des données de production ou une action externe non approuvée, s’arrêter et demander l’accord.
