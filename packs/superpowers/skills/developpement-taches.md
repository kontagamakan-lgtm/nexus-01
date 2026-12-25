---
name: developpement-taches
title: Développement par tâches : conformité puis qualité
description: À utiliser pour exécuter un plan en tâches indépendantes. Traite une tâche à la fois, vérifie la conformité au plan puis la qualité du code et garde une trace des preuves.
tags: methode, execution, revue, qualite
---

# Développement par tâches

Cette compétence adapte le développement guidé par tâches de Superpowers.
NEXUS-01 ne fournit pas d’outil de sous-agent : la boucle est appliquée par
l’agent courant, en séquentiel et avec des preuves. Elle ne crée aucun agent
externe et ne contourne aucune confirmation.

## Quand l’utiliser

- Le plan contient plusieurs tâches indépendantes.
- Chaque tâche peut être testée et revue séparément.
- La personne a approuvé le plan et demandé son exécution.

Pour une seule petite tâche, `execution-plan` suffit. Pour un travail non
découpé, retourne à `redaction-plan`.

## Préparation

- Lis le plan complet et la conception associée.
- Vérifie l’espace de travail avec `isolation-branche` si nécessaire.
- Note la base de tests réelle avant modification.
- Crée un suivi court : numéro de tâche, fichiers touchés, tests lancés,
  statut et preuve. Ce suivi peut rester dans le message ou dans le plan.
- Repère les actions qui demandent une confirmation humaine.

## Boucle pour chaque tâche

### 1. Lire la tâche et le contexte utile

Relis la tâche complète, ses interfaces et les conventions des fichiers
concernés. Ne t’appuie pas seulement sur le résumé de la tâche précédente.

### 2. Implémenter avec TDD

Applique `tdd` : test qui échoue d’abord, code minimal, test qui passe,
nettoyage. Respecte les étapes du plan et ne prends pas de liberté hors
périmètre sans le dire.

### 3. Vérifier la conformité au plan

Fais une première revue, orientée conformité :

- Tout ce que la tâche demande est-il présent ?
- Rien d’autre n’a-t-il été ajouté sans demande ?
- Les noms, chemins, signatures et valeurs correspondent-ils au plan ?
- Les tests couvrent-ils le comportement demandé ?
- Les sorties de test et de vérification sont-elles relues ?

Si un point manque, corrige-le avant de passer à la qualité.

### 4. Vérifier la qualité

Fais une seconde revue, orientée qualité :

- Lis le diff réel, pas seulement ton intention.
- Cherche les erreurs non gérées, les cas limites, les secrets, les
  injections, les accès hors périmètre et les effets de bord.
- Vérifie la lisibilité, les doublons, la taille des fichiers et la cohérence
  avec le reste du dépôt.
- Vérifie que les tests échouent vraiment sans le correctif quand c’est
  possible, et qu’ils ne masquent pas une erreur.

### 5. Boucle de correction

Corrige les problèmes critiques et importants. Refais le cycle rouge-vert et
relance la vérification complète de la tâche. Les remarques mineures peuvent
aller dans une liste pour la fin, sauf si elles cachent un risque.

### 6. Terminer la tâche

Mets à jour le suivi et la case à cocher uniquement si les preuves existent.
N’enchaîne pas sur la tâche suivante avec une vérification en échec ou un
doute non résolu.

## Si le plan est faux

Ne force pas son exécution. Documente l’écart : ce que le plan disait, ce que
le dépôt montre, pourquoi cela change le résultat. Propose une correction
minimale du plan et demande l’accord si elle change le périmètre ou le
comportement.

## Revue finale

Quand toutes les tâches sont terminées, utilise `revue-code-demande` sur
l’ensemble du changement, puis `verification-avant-fin`. Corrige les points
critiques et importants, relance les tests, puis présente le résultat et les
limites réelles. Termine par `fin-branche` pour les options Git, sans effectuer
de fusion, de poussée ou de suppression sans accord humain.

## Erreurs fréquentes

- Faire confiance à un rapport de test sans lire la sortie.
- Mélanger plusieurs tâches dans un même diff.
- Sauter la revue de conformité et ajouter des fonctions hors plan.
- Ignorer une sortie de test rouge ou un avertissement de sécurité.
- Créer un agent ou un outil externe pour imiter les sous-agents.
- Pousser ou fusionner sans demande explicite.
