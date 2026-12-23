---
name: fin-branche
title: Fin de branche : livrer sans rien casser
description: À utiliser quand les tâches sont terminées et vérifiées. Vérifie les tests, présente les options de livraison et attend le choix humain avant fusion, poussée ou nettoyage.
tags: methode, git, livraison, securite
---

# Fin de branche

Cette compétence s’utilise quand l’implémentation est terminée et que les
vérifications sont vertes. Elle t’aide à proposer une fin propre sans jamais
décider seul de fusionner, pousser ou supprimer.

## Principe de base

Une action Git visible ou irréversible demande un accord humain clair :
fusion, poussée, création de pull request, suppression de branche ou de
worktree. Ne considère pas « continue », « exécute le plan » ou « c’est bon »
comme un accord de poussée. Attends une demande explicite.

## Ne supprime pas les fichiers non suivis

Les fichiers non suivis ou les modifications locales qui ne viennent pas de
ton travail ne t’appartiennent pas. Ne les supprime pas, ne les écrase pas et
ne lance pas de nettoyage brutal. Signale-les à la personne si besoin.

## Étape 1 : vérifier les tests

Lance les commandes de vérification prévues par le plan ou le dépôt. Lis la
sortie complète et note le code de sortie. Applique `verification-avant-fin`
avant toute conclusion. Si un test échoue, ne présente pas les options de
livraison : utilise `debogage-systematique` ou signale le blocage.

## Étape 2 : regarder l’environnement

Avec les outils existants et les confirmations nécessaires, vérifie :

- La branche courante et la branche de base.
- Les fichiers modifiés, ajoutés et non suivis.
- L’existence d’un worktree ou d’un dossier séparé.
- Les commits éventuellement déjà créés.
- Si le dépôt ou le dossier est un vrai dépôt Git.

Ne modifie aucune de ces informations à cette étape.

## Étape 3 : présenter les options

Présente clairement les choix possibles et leur effet :

1. **Fusion locale** : intégrer la branche dans la branche de base après
   vérification. Demande l’accord et vérifie les tests après fusion.
2. **Poussée et pull request** : pousser la branche sur le dépôt distant et
   créer une demande de revue si ce dépôt et cet accès existent. Demande un
   accord explicite et ne pousse jamais sans demande.
3. **Garder tel quel** : laisser la branche et le worktree en place pour une
   revue humaine ou un travail ultérieur.
4. **Nettoyer uniquement après accord** : supprimer le worktree ou la branche
   créés par ce travail si la personne le demande et si leur état est propre.
   Une branche non fusionnée contenant du travail ne se supprime pas sans
   confirmation forte.

Recommande l’option la plus sûre selon l’état du dépôt et explique en une
phrase pourquoi.

## Étape 4 : exécuter seulement le choix retenu

Pour une fusion locale : vérifie que la branche de base est propre, effectue
la fusion, relance les tests et lis la sortie. Si la fusion échoue, arrête-toi
et montre le conflit sans forcer.

Pour une poussée ou une pull request : vérifie d’abord les tests et le diff,
demande l’accord, utilise `shell_run` avec confirmation, et rapporte l’URL ou
le message réel. N’utilise jamais de force push ni de suppression de branche
distante.

Pour garder tel quel : indique la branche et le chemin, et laisse l’état
intact.

Pour un nettoyage : vérifie les fichiers non suivis et les commits non
fusionnés, puis supprime uniquement l’espace créé pour ce travail, avec accord
explicite. Ne touche jamais au dossier principal ni aux fichiers de
l’utilisateur.

## Étape 5 : rapport final

Indique :

- ce qui a été vérifié et la sortie réelle ;
- ce qui n’a pas été vérifié ;
- la branche ou le chemin final ;
- les actions effectuées et celles laissées à la personne ;
- les limites ou points ouverts.

## Erreurs fréquentes

- Pousser ou fusionner parce que les tests passent.
- Supprimer un worktree contenant des modifications non validées.
- Déclarer « terminé » sans lancer la vérification complète.
- Nettoyer des fichiers non suivis qui ne t’appartiennent pas.
- Forcer une fusion ou une poussée après un conflit.
- Cacher un test rouge pour livrer plus vite.
