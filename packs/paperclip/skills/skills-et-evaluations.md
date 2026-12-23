---
name: skills-et-evaluations
title: Compétences et évaluations : améliorer avec des preuves
description: À utiliser pour créer, importer ou améliorer une méthode de travail. Passe par l’audit, les épingles, les évaluations locales et les propositions, sans serveur Skill Studio ni synchronisation automatique.
tags: competence, evaluation, amelioration, methode
---

# Compétences et évaluations

Paperclip propose un studio de compétences partagées, des versions et des
tests enregistrés. NEXUS-01 possède déjà l’essentiel : compétences Markdown
versionnées, audit d’extension, commandes, évaluations locales, revue et
historique. Utilise ces fonctions.

## Cycle d’amélioration

1. Partir d’un besoin réel observé dans une tâche ou un échec.
2. Écrire une méthode courte, en français, sans script ni secret.
3. Auditer et épingler la compétence ou la commande avant import.
4. Choisir une évaluation locale existante ou ajouter un scénario par un clic
   humain dans les Évaluations.
5. Comparer avant et après sur des preuves, pas sur une impression.
6. Conserver la version utile et archiver le doublon.

## Bonnes méthodes

Une compétence doit dire quand elle s’applique, quoi faire, quoi ne pas faire
et comment vérifier le résultat. Elle ne donne aucun droit. Elle ne demande
pas de désactiver une confirmation ou de sortir du périmètre autorisé.

Les commandes `/nom` sont des raccourcis. Elles ne doivent pas se déclencher
sur un sujet sans rapport et ne doivent pas créer de fichier caché.

## Tests et évaluations

Utilise les scénarios locaux pour vérifier un comportement stable. Un test
réussi ne prouve que ce test. Un test échoué est une information utile :
corrige la méthode ou le code, puis relance le test ciblé. Ne modifie pas un
test pour le faire passer sans corriger la cause.

## Auto-évolution

Les compétences importées d’un pack gardent leur source propre, distincte de
l’auto-évolution. Une compétence proposée par l’auto-évolution suit les règles
de l’application et reste annulable. Ne mélange pas les deux sources et ne
supprime pas un garde-fou au nom de l’amélioration continue.
