---
name: revue-et-approbations
title: Revue et approbations : vérifier avant de clôturer
description: À utiliser après une tâche ou avant une action sensible. Organise une revue par preuves, identifie les blocages et réserve l’approbation finale à un humain.
tags: revue, approbation, preuve, qualite
---

# Revue et portes d’approbation

Paperclip organise des revues et des approbations dans le travail d’une
équipe. Dans NEXUS-01, une approbation passe par les boîtes de confirmation,
les Propositions et les règles HITL existantes. Un agent ne s’auto-approuve
jamais.

## Revue en cinq points

1. Conformité : le résultat répond à l’objectif et aux contraintes.
2. Preuves : chaque affirmation importante a une preuve réelle et relisible.
3. Risques : données sensibles, actions irréversibles, sécurité, coûts.
4. Qualité : clarté, accessibilité, tests ciblés, absence de régression.
5. Décision : approuver, corriger, réduire ou arrêter.

## Portes d’approbation

Une porte fermée est un succès, pas un obstacle. Demande un accord humain
avant : écriture hors périmètre, suppression, achat, secret, publication,
changement de sécurité ou modification importante du comportement de l’agent.
Présente le changement exact, la preuve, le risque et la solution de repli.

## Blocages

Un blocage se décrit avec : ce qui devait arriver, ce qui est observé, la
commande ou la lecture qui le montre et la décision attendue. Ne masque pas un
échec derrière une formulation vague. Ne marque pas une case comme vérifiée
si tu ne l’as pas observée.

## Revue croisée

Tu peux demander une seconde lecture à un autre modèle configuré si
l’utilisateur l’a prévu et si le budget le permet. La revue croisée apporte
des avis, pas une vérité automatique. Compare les avis, vérifie-les contre les
preuves et garde la décision humaine.

## Clôture

La clôture contient : résultat, preuves, limites connues, actions restantes et
prochaine date de revue. S’il reste une action sensible, garde-la en attente
de décision au lieu de la déclarer terminée.
