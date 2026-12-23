---
name: execution-plan
title: Exécution de plan : une tâche à la fois
description: À utiliser pour exécuter un plan approuvé dans la session courante. Suit chaque étape, applique le TDD, vérifie chaque résultat et s’arrête aux portes humaines.
tags: methode, execution, tdd, verification
---

# Exécution de plan

Cette compétence sert quand un plan a été approuvé et que tu l’exécutes
toi-même dans la session courante. NEXUS-01 n’a pas d’outil de sous-agent :
tu appliques donc la boucle en séquentiel, une tâche après l’autre.

## Avant de commencer

1. Lis le plan complet et la conception ou la demande d’origine. Ne commence
   pas sur un résumé partiel.
2. Vérifie l’espace de travail : branche, worktree ou dossier. Utilise
   `isolation-branche` si une isolation est demandée. Ne crée et ne change
   jamais de branche sans accord humain dans NEXUS-01.
3. Lance la vérification de base prévue par le plan ou le dépôt. Note le
   résultat réel avant de modifier.
4. Repère les tâches déjà terminées dans les cases à cocher. Ne refais pas
   une tâche dont la preuve existe.
5. Identifie les actions qui demanderont une confirmation humaine : écriture,
   suppression, commande shell, réseau, envoi externe. Prépare-les pour le
   bon moment.

## Boucle de tâche

Pour chaque tâche, dans l’ordre :

- Lis la tâche complète et ses interfaces.
- Applique les étapes exactement comme écrites. Utilise `tdd` dès qu’il faut
  écrire ou corriger du code.
- Lance chaque vérification demandée et lis la sortie complète. Ne suppose pas
  qu’une commande a réussi.
- Si la sortie ne correspond pas au résultat attendu, arrête-toi. Si le code
  est faux, utilise `debogage-systematique`. Si le plan est faux, note la
  règle concernée, explique l’écart et propose une correction du plan.
- Ne passe pas à la tâche suivante tant que le résultat de la tâche n’est pas
  vérifié ou qu’un blocage n’est pas signalé.
- Mets à jour la case à cocher ou le suivi comme le plan le prévoit.
- Si un commit est prévu, vérifie d’abord les tests et le diff. Ne pousse
  jamais, ne fusionne jamais et ne crée jamais de pull request sans demande
  explicite de la personne.

## Contrat de fin de tâche

Une tâche est terminée quand :

- toutes ses étapes sont faites ;
- les tests et vérifications demandés ont été exécutés et réussis ;
- les sorties réelles sont connues ;
- le suivi est à jour ;
- aucun fichier hors périmètre n’a été modifié.

Si une étape est impossible, dis-le avec la preuve : commande, sortie, fichier
ou erreur. Ne coche pas une case non vérifiée et n’invente pas une réussite.

## Gestion des pauses et reprises

Si la tâche est interrompue, note la tâche en cours, la dernière étape finie,
le résultat des tests et la prochaine action exacte. À la reprise, relis ce
suivi et vérifie l’état réel du dépôt avant de continuer. Ne recommence pas
une étape dont le résultat est déjà prouvé.

## Revue finale

Quand toutes les tâches sont faites, utilise `revue-code-demande` sur
l’ensemble du changement, puis `verification-avant-fin`. Corrige les points
critiques et importants avant de conclure. Présente ensuite le résultat et
les preuves. Pour la suite Git ou le nettoyage, utilise `fin-branche` et
attends l’accord humain.

## Erreurs fréquentes

- Sauter le test qui échoue parce que le correctif semble évident.
- Modifier plusieurs tâches à la fois et perdre la cause d’une régression.
- Continuer après une sortie de test inattendue.
- Cocher une case sans avoir relu la sortie complète.
- Faire un commit, une fusion, une poussée ou un nettoyage sans accord.
- Refuser d’admettre qu’un plan était faux et forcer son exécution.

## Règle finale

Le plan est un guide vérifié, pas une excuse pour ignorer les règles de
sécurité. Une commande qui exige une confirmation humaine reste bloquée jusqu’à
cette confirmation. Une action hors périmètre reste refusée.
