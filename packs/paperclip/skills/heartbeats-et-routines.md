---
name: heartbeats-et-routines
title: Heartbeats et routines : planifier sans réveil caché
description: À utiliser pour transformer un travail récurrent en routine explicite. Réutilise la planification et les routines de NEXUS-01 avec déclencheur, budget, limites et arrêt clair.
tags: routine, planification, automatisation, limite
---

# Heartbeats et routines dans NEXUS-01

Un heartbeat Paperclip réveille un agent pour vérifier des tâches ou suivre
des messages. NEXUS-01 ne lance pas de démon caché depuis un pack Markdown.
Le travail récurrent passe uniquement par les fonctions existantes de
Planification, de Routines et de mode autonome.

## Fiche de routine

- Nom : court et explicite.
- Objectif : le résultat attendu à chaque exécution.
- Déclencheur : action humaine, heure, jour ou intervalle déjà supporté.
- Entrée : dossier, note, requête ou source locale autorisée.
- Sortie : fichier, note, proposition ou résumé à un endroit précis.
- Limite : durée, nombre d’exécutions par jour et budget quotidien.
- Arrêt : condition qui coupe la routine.
- Vérification : preuve produite et moyen de la relire.
- Responsable humain : qui reçoit les erreurs et décide de continuer.

## Règles

1. Ne crée une planification ou une routine qu’avec l’accord de l’utilisateur
   et via les écrans ou outils prévus de NEXUS-01.
2. Une routine ne doit pas s’auto-agrandir, augmenter son budget ni modifier
   ses propres limites.
3. Les actions sensibles gardent les confirmations et les règles HITL.
4. Chaque exécution laisse une trace ou un rapport lisible.
5. Si une exécution échoue deux fois de suite, arrête-la et propose une
   correction manuelle.

## Routines utiles

- Relecture matinale des propositions en attente.
- Résumé hebdomadaire des évaluations et des erreurs.
- Vérification d’un dossier autorisé et production d’un rapport.
- Revue de coûts et de budget.
- Nettoyage des brouillons ou artefacts expirés selon une règle approuvée.

Évite les routines fourre-tout. Une routine = un objectif, une sortie et un
critère d’arrêt. Une routine sans preuve est une dépense sans contrôle.

## Anti-patterns

Pas de réveil permanent, pas de surveillance secrète d’un service externe,
pas d’envoi automatique de message ou de publication, pas de relance infinie.
Le mode autonome respecte les mêmes limites et reste borné par les réglages.
