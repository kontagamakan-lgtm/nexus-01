---
name: infisical-agent
title: Agent Infisical
description: Configurer l’Agent Infisical pour rendre des secrets dans des fichiers avec des modèles Go, gérer le cycle de vie des jetons, exit-after-auth, la révocation à l’arrêt et les limites de licence.
---
# Agent Infisical

## Quand utiliser l’Agent

- Pour un service long qui a besoin d’un fichier de configuration ou d’un fichier `.env` mis à jour sans modifier son code.
- Pour un conteneur d’initialisation qui rend les secrets une seule fois puis s’arrête.
- Pour un side-car qui renouvelle son jeton et réécrit les fichiers quand les secrets changent.
- Pour un simple script ponctuel, `infisical secrets-manager run` est plus léger que l’Agent.
- L’Agent écrit des fichiers locaux ; il ne remplace pas un gestionnaire de secrets Kubernetes ni une synchronisation vers un service tiers.

## Structure YAML

- Le fichier décrit l’authentification, les puits de sortie et les modèles Go.
- Préférer l’authentification native de la plateforme (Kubernetes, AWS IAM, Azure, GCP) à Universal Auth quand elle existe.
- Utiliser une identité machine dédiée, avec le moins de droits possible.
- Déclarer un modèle qui liste les secrets nécessaires et écrit un fichier avec des permissions restrictives.
- Éviter les puits de jetons d’accès bruts quand un modèle de secrets suffit.

## Modèles Go

- Les fonctions usuelles listent les secrets d’un projet et d’un environnement, ou lisent un secret par son nom.
- Pour un fichier `.env`, parcourir les secrets et écrire des paires clé-valeur.
- Pour une base de données, préférer un secret dynamique à un mot de passe statique.
- Tester le modèle avec un environnement de développement.
- Ne jamais inclure de valeur réelle dans le modèle, le YAML ou un journal.

## Cycle de vie et arrêt

- Le renouvellement du jeton est automatique ; surveiller les journaux sans y exposer de secret.
- Pour un conteneur d’initialisation ou un rendu unique, activer `exit-after-auth` dans la configuration YAML afin que l’Agent rende les secrets puis s’arrête.
- Pour un side-car, activer la révocation des identifiants à l’arrivée à l’arrêt afin que le jeton ou le bail soit révoqué proprement.
- En cas d’échec de rendu, l’Agent doit échouer clairement sans écrire un fichier partiel exposant des secrets.
- Prévoir une commande de rechargement applicatif après modification des secrets, avec un délai raisonnable.

## Limites de licence et de risque

- Certaines fonctions avancées de l’Agent, les secrets dynamiques, les synchronisations et certaines garanties de conformité dépendent de l’offre Infisical et de sa licence ; vérifier la documentation officielle et la licence applicable avant de concevoir dessus.
- L’auto-hébergement Communautaire ne donne pas forcément accès à toutes les fonctions Enterprise.
- Ne pas promettre une fonction payante comme disponible sans vérifier l’édition utilisée.
- Les fichiers rendus restent des secrets en clair sur l’hôte : protéger les répertoires, les sauvegardes et les journaux.
- Cette fiche ne configure pas les fournisseurs de NEXUS-01, qui lisent leurs clés dans leur stockage chiffré et leurs pools.
