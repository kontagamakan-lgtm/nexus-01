---
name: infisical-auto-hebergement
title: Auto-hébergement Infisical
description: Déployer et exploiter Infisical auto-hébergé avec conteneurs, PostgreSQL et Redis, gérer la clé de chiffrement, la haute disponibilité, les sauvegardes et les limites de licence.
---
# Auto-hébergement Infisical

## Architecture et prérequis

- Infisical auto-hébergé s’appuie sur PostgreSQL pour les données et Redis pour les files de travail et tâches planifiées.
- L’application est sans état : la montée en charge se fait par réplicas supplémentaires derrière un équilibreur.
- Prévoir un chiffrement TLS en amont et des pare-feu restrictifs sur la base, le cache et l’interface.
- Utiliser une version épinglée de l’image et de ses dépendances, pas la dernière étiquette mouvante.
- Séparer les environnements et ne pas partager la même base entre production et test.

## Clé de chiffrement et secrets du déploiement

- La clé de chiffrement racine protège tous les secrets au repos : la sauvegarder dans un coffre hors ligne et ne jamais la perdre.
- Une clé perdue rend les secrets illisibles ; une clé divulguée impose une rotation selon la procédure officielle.
- Ne jamais écrire cette clé dans un dépôt, un fichier Markdown ou un journal.
- Définir des secrets d’authentification distincts et solides pour chaque instance.
- Restreindre les droits des fichiers de configuration et des sauvegardes.

## Redis, PostgreSQL et disponibilité

- Configurer Redis avec la politique d’éviction sans éviction, car évincer des clés sous pression mémoire perdrait des tâches en attente.
- Activer la persistance Redis et sauvegarder Redis avec PostgreSQL.
- Surveiller l’espace disque, la mémoire, les connexions et les files en attente.
- Prévoir des sauvegardes testées par restauration, pas seulement planifiées.
- Dimensionner les instances et la base selon la charge ; ajouter des réplicas applicatifs plutôt qu’un seul gros conteneur.

## Exploitation et mise à jour

- Surveiller la santé de l’application, de la base et du cache.
- Mettre à jour par étapes : sauvegarde, environnement de test, migration, production.
- Vérifier que les sauvegardes sont chiffrées et que leur accès est aussi protégé que la base.
- Documenter la procédure d’incident : rotation de clé, restauration, révocation des identités compromises.
- Ne pas exposer l’interface d’administration sur Internet sans protection forte.

## Limites de licence

- L’édition Communautaire auto-hébergée ne couvre pas toutes les fonctions payantes : authentification d’entreprise, conformité renforcée, images spécifiques, haute disponibilité gérée et fonctions avancées de secrets ou de chiffrement dépendent de la licence.
- Vérifier la grille officielle des fonctions et le contrat applicable avant de promettre une capacité.
- Prévoir les coûts d’exploitation, de sauvegarde et de conformité dans la décision.
- Les limites de licence ne modifient pas les droits de NEXUS-01 : ce guide reste une documentation de référence.
