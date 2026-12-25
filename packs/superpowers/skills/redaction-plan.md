---
name: redaction-plan
title: Rédaction de plan : tâches courtes et vérifiables
description: À utiliser après une conception approuvée, avant de coder. Produit un plan en tâches courtes avec fichiers exacts, tests, vérifications et critères de fin.
tags: methode, plan, tdd, organisation
---

# Rédaction de plan

Écris un plan qu’une personne qui n’a pas vu le dépôt ni la conception peut
suivre sans deviner. Elle connaît le langage du projet et les conventions une
fois les noms et signatures donnés. Ce qu’elle ne peut pas deviner, ce sont
tes décisions : fichiers, noms, signatures, valeurs, tests qui prouvent chaque
tâche. Écris ces décisions noir sur blanc.

Le plan doit rester sobre : DRY, YAGNI, TDD et commits fréquents si le dépôt
utilise Git. Une tâche est la plus petite unité qui porte son propre cycle de
test et mérite une revue.

## Vérifier le périmètre

Si la conception couvre plusieurs sous-systèmes indépendants, propose un plan
par sous-système. Chaque plan doit produire un résultat utilisable et testable
seul. Ne mélange pas une refonte de sécurité et une nouvelle interface dans
le même premier plan si elles peuvent avancer séparément.

## Structure des fichiers

Avant les tâches, cartographie les fichiers créés ou modifiés et la
responsabilité de chacun.

- Une responsabilité claire par fichier ou module.
- Préfère des fichiers ciblés aux fichiers qui font trop de choses.
- Regroupe ce qui change ensemble, coupe par responsabilité plutôt que par
  couche technique abstraite.
- Respecte les conventions du dépôt existant. Si un fichier Touché grandit
  trop, prévois une découpe dans le plan au lieu de le laisser dépasser les
  limites du projet.
- Dans NEXUS-01, respecte les limites d’architecture : fichiers source sous
  mille lignes, pas de nouvel outil agent sans demande explicite, pas de
  modification des règles de sécurité ni de l’auto-évolution.

## Découper les tâches

Une tâche est le plus petit ensemble qui a son propre test et une valeur
indépendante. Regroupe l’installation, la configuration et la documentation
dans la tâche dont le résultat en a besoin. Sépare uniquement quand une
personne pourrait refuser une tâche tout en acceptant sa voisine.

Chaque étape du plan est une action avec un résultat vérifiable :

1. Écrire le test qui échoue.
2. Lancer le test et constater l’échec attendu.
3. Implémenter le minimum pour réussir.
4. Lancer le test et constater la réussite.
5. Nettoyer si nécessaire et relancer les tests.
6. Mettre à jour la case à cocher et passer à la suite.

## En-tête du plan

Chaque plan commence par un en-tête clair :

- Titre et date.
- Objectif en une phrase.
- Architecture en deux ou trois phrases.
- Technologies ou outils réels du dépôt.
- Référence vers la conception ou la demande d’origine.
- Contraintes globales avec les valeurs exactes applicables.
- Points de vigilance : les cinq cas limites ou modes d’échec les plus
  probables que les tests de tâches doivent préciser.

## Modèle de tâche

Pour chaque tâche, écris :

- **Tâche N** et le composant concerné.
- **Fichiers** : créer, modifier, tester, avec chemins exacts.
- **Interfaces** : ce que la tâche consomme et ce qu’elle produit, avec noms
  et types exacts.
- **Étapes** en cases à cocher.
- **Vérification** : commande exacte, sortie ou test attendu.
- **Dépendances** : tâches précédentes nécessaires ou aucune.
- **Rollback** : comment annuler proprement si le dépôt le permet.

Exemple de formulation :

- [ ] Étape 1 : écrire le test du comportement précis et son assertion.
- [ ] Étape 2 : lancer la commande ciblée et confirmer l’échec attendu.
- [ ] Étape 3 : implémenter la fonction ou le correctif minimal.
- [ ] Étape 4 : relancer la commande ciblée et confirmer la réussite.
- [ ] Étape 5 : vérifier les régressions voisines et mettre à jour le suivi.

## Où enregistrer le plan

Place-le par défaut dans `docs/superpowers/plans/AAAA-MM-JJ-sujet.md` si le
dossier autorisé le permet. Sinon utilise un espace de travail ou une note
projet avec l’accord de l’utilisateur. Ne modifie jamais un fichier protégé de
l’auto-évolution. Demande confirmation avant toute écriture si le mode manuel
l’exige.

## Qualité des étapes

Une étape doit permettre d’écrire exactement une chose raisonnable sans
question. Pour un test, donne le nom, l’entrée et l’assertion. Pour une
implémentation, donne le chemin, le nom, la signature et seulement les
décisions que le test ne fixe pas. Pour une commande de vérification, donne la
commande exacte et le résultat attendu. Pour un commit, donne les fichiers et
le message si le dépôt suit Git ; ne pousse jamais sans demande explicite.

## Avant de présenter le plan

- Vérifie que chaque tâche a son test ou sa vérification.
- Vérifie qu’aucun fichier ou nom le reste vague.
- Vérifie que les interfaces entre tâches sont cohérentes.
- Vérifie que le plan ne contient pas de fonctionnalité hors conception.
- Vérifie que les actions sensibles restent soumises à confirmation.

Quand le plan est prêt, présente-le et attends l’accord ou le feu vert de la
personne avant de l’exécuter. La suite est `execution-plan` ou
`developpement-taches`.
