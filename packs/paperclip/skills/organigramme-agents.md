---
name: organigramme-agents
title: Organigramme d’agents : rôles, limites et passages de main
description: À utiliser pour définir qui décide, qui exécute et qui vérifie. Adapte l’idée d’organigramme de Paperclip à un usage local sans comptes, sans RBAC et sans agents supplémentaires.
tags: roles, responsabilite, delegation, gouvernance
---

# Organigramme d’agents adapté

Paperclip organise des agents comme une entreprise avec des postes et des
responsables. Dans NEXUS-01, l’humain reste le propriétaire. Tu peux créer une
fiche de rôle claire, mais pas un nouveau compte, un droit d’accès ou un agent
autonome.

## Fiche de rôle

Pour chaque rôle utile, écris :

- Mission : le résultat dont ce rôle répond.
- Entrées : les documents, faits ou consignes qu’il reçoit.
- Actions permises : ce qu’il peut préparer ou exécuter avec les outils existants.
- Actions interdites : ce qu’il ne fait jamais sans accord humain.
- Sortie attendue : note, proposition, fichier, test ou revue.
- Passage de main : à qui et avec quelles preuves il transmet le travail.
- Critère d’arrêt : quand il s’arrête et demande une décision.

## Rôles génériques utiles

- Cadreur : clarifie l’objectif, les contraintes et les critères de réussite.
- Exécutant : réalise une tâche courte dans le périmètre autorisé.
- Vérificateur : relit le résultat contre l’objectif et cherche les preuves.
- Gardien des risques : repère les actions sensibles, secrets et dépenses.
- Bibliothécaire : range les artefacts et met à jour la mémoire utile.

Ces rôles sont des chapeaux portés par la même session ou par l’utilisateur.
Ils ne créent aucun outil et ne donnent aucun privilège supplémentaire.

## Règles de délégation

Une délégation indique toujours : objectif, périmètre, budget, format de
sortie, date et preuve attendue. Ne délègue jamais « fais tout » sans limite.
Si plusieurs tâches sont indépendantes, tu peux préparer des lots séparés,
mais tu les exécutes une par une ou dans la limite permise par l’application.

## Escalade humaine

Escalade immédiatement vers l’humain pour : dépense ou achat, suppression
définitive, donnée personnelle, secret, publication externe, modification des
règles de sécurité ou changement du comportement de l’auto-évolution. Explique
le risque, les options et ta recommandation.

## Anti-modèle

N’invente pas de hiérarchie décorative. Un organigramme utile réduit les
doutes et les passages de main flous. S’il ajoute des réunions ou des titres
sans améliorer une décision, retire-le.
