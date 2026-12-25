---
name: freefall-automatisation
title: Automatisation Freefall : routines et tâches encadrées
description: Proposer une routine Freefall ou une tâche MCP sûre : dry-run, mode Background, 40 étapes maximum, validation humaine avant enregistrement et avant rejeu, sans secret ni valeur brute.
---

# Freefall — automatisation encadrée

Cette fiche explique comment préparer une tâche répétitive sûre avec Freefall et NEXUS-01 : observation, routine plafonnée et rejeu contrôlé. Elle ne crée aucun outil, aucun onglet et aucune règle d’auto-évolution.

## Avant d’automatiser

1. Vérifier que la tâche a déjà réussi au moins une fois manuellement.
2. Identifier les outils utilisés et vérifier qu’aucun n’est sensible, dangereux ou lié à un serveur MCP en écriture.
3. Retirer de la description tout secret, jeton, mot de passe, coordonnée bancaire, valeur brute ou donnée personnelle inutile.
4. Décrire le résultat attendu et le critère de vérification.

## Forme d’une routine

Une routine Freefall contient :

- un titre court et un objectif en une phrase ;
- la demande d’origine, nettoyée de tout secret ;
- la liste ordonnée des outils utilisés, sans arguments bruts ;
- **40 étapes maximum** ; au-delà, découper la tâche ou renoncer à la routine ;
- aucun outil sensible, aucun outil MCP, aucun outil dangereux ;
- une date de création et l’identifiant de l’exécution d’origine.

Le stockage se fait dans l’artefact chiffré `routines.json`, séparé de la mémoire projet et des propositions d’auto-évolution.

## Validation humaine

- NEXUS-01 peut **proposer** d’enregistrer une tâche réussie en routine. La proposition reste à l’état de brouillon et n’a aucun effet.
- L’enregistrement exige un clic humain de confirmation (`confirm: true`) et produit l’audit `routine_saved`.
- Le rejeu exige une seconde confirmation (`confirm: true`) et produit l’audit `routine_replayed`. Le rejeu passe par l’agent et les outils existants : chaque outil conserve ses confirmations, son périmètre et son audit.
- Supprimer une routine est immédiat et audité.

## Déroulement recommandé

1. Lire la proposition de routine et vérifier chaque étape.
2. Corriger la formulation si elle contient une donnée sensible ou une action trop large.
3. Enregistrer après confirmation.
4. Rejouer sur un cas simple en mode Background, avec observation.
5. Comparer le résultat au critère de vérification.
6. En cas d’écart ou d’erreur : arrêter avec « Tout arrêter », corriger ou supprimer la routine. Ne pas relancer en boucle.

## Serveur MCP Freefall

Le serveur `freefall mcp` reste désactivé par défaut. S’il est activé, seuls les outils de la liste blanche sont joignables ; les actions exigent `allowActions: true`, une confirmation par appel et l’audit `freefall_mcp_call`. Utiliser de préférence l’observation et la lecture d’état avant toute action.

## Ce que l’automatisation ne fait jamais

- Modifier l’auto-évolution, ses cycles ou ses propositions.
- Appliquer seule une routine, une compétence ou un réglage.
- Masquer une confirmation ou réutiliser un accord pour une autre action.
- Envoyer un secret dans un prompt, une trace, un journal ou une routine.
- Dépasser 40 étapes ou enchaîner deux actions sensibles en parallèle : le verrou d’action unique répond `ACTION_LOCKED`.

## Liste de contrôle

- La tâche a-t-elle déjà réussi manuellement ?
- La routine contient-elle 40 étapes ou moins, sans secret ni valeur brute ?
- La confirmation d’enregistrement a-t-elle été donnée ?
- La confirmation de rejeu a-t-elle été donnée séparément ?
- Le résultat a-t-il été vérifié après rejeu ?
