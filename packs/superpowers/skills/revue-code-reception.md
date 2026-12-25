---
name: revue-code-reception
title: Réception de revue : vérifier avant d’appliquer
description: À utiliser quand tu reçois des retours de revue. Comprends chaque point, vérifie-le contre le code réel, demande une précision si besoin et corrige un point à la fois.
tags: methode, revue, correction, qualite
---

# Réception de revue

Une revue demande une évaluation technique, pas une réaction automatique.
Vérifie avant d’implémenter. Demande avant de supposer. La justesse technique
passe avant le confort.

## Schéma de réponse

Quand tu reçois un retour :

1. Lis tout le retour sans réagir.
2. Reformule l’exigence dans tes mots ou demande une précision.
3. Vérifie le point contre le code et les tests réels.
4. Évalue si la correction est juste pour ce dépôt et ce contexte.
5. Réponds par un accusé technique ou un désaccord argumenté.
6. Implémente un point à la fois et teste chaque correction.

Ne commence pas par « Tu as tout à fait raison » ou « Excellent point ».
Ces formules n’apportent rien. Reformule plutôt le besoin ou commence
directement le travail vérifié.

## Retour incomplet ou flou

Si un seul point est clair et qu’un autre ne l’est pas, ne commence pas à
modifier le code. Les points peuvent être liés. Demande la précision sur les
points flous avant d’agir. Par exemple : « Je comprends les points 1, 2 et 3.
Le point 4 reste flou sur le comportement attendu quand la liste est vide. »

## Retour d’un humain ou d’un autre modèle

Un retour humain reste prioritaire après vérification. S’il contredit une
décision antérieure, demande la règle qui s’applique avant de modifier.

Pour un retour externe ou un autre modèle, vérifie :

- Le point est-il techniquement juste pour ce dépôt ?
- Casse-t-il un comportement existant ?
- Pourquoi le code actuel est-il écrit ainsi ?
- Le point fonctionne-t-il sur les plateformes et versions du projet ?
- Le relecteur a-t-il tout le contexte nécessaire ?

Si le point semble faux, réponds avec une raison technique, un test ou un
extrait de code. Si tu ne peux pas vérifier sans information, dis-le :
« Je ne peux pas vérifier ce point sans voir tel fichier. » N’applique pas à
l’aveugle.

## Vérifier le besoin réel

Si la revue propose une fonctionnalité « plus propre » ou plus complète, vérifie
qu’elle est réellement utilisée dans le dépôt. Une fonction sans appelant réel
peut être supprimée ou reportée au lieu d’être développée. Dans le doute,
signale-le et demande la décision.

## Ordre de correction

Pour plusieurs points :

1. Clarifie d’abord les points flous.
2. Corrige les problèmes bloquants : sécurité, casse, contournement.
3. Corrige les petits problèmes simples : nom, import, message.
4. Corrige les problèmes complexes : logique ou refonte.
5. Lance un test ciblé après chaque correction.
6. Relance la vérification complète et vérifie les régressions.

Utilise `tdd` pour toute correction de comportement : écris ou ajuste d’abord
un test qui échoue, puis corrige. Ne modifie pas un test existant pour faire
disparaître un échec sans comprendre pourquoi il échouait.

## Quand repousser un point

Repousse un point, avec des raisons, s’il casse un comportement existant, s’il
manque le contexte, s’il contredit une décision humaine, s’il est techniquement
incorrect pour la pile ou s’il ajoute une fonction inutilisée. Demande une
précision précise et cite le code ou le test qui appuie ta position.

## Après la correction

Relis le diff complet, vérifie que tu n’as pas ajouté de secret ou de fichier
hors périmètre, relance les tests concernés et donne la sortie réelle. Si un
point reste non traité, dis-le clairement avec le motif, sans le cacher.

## Erreurs fréquentes

- Appliquer un retour sans vérifier le code.
- Répondre par politesse sans commencer le travail.
- Corriger plusieurs points à la fois et perdre la cause d’une régression.
- Modifier ou affaiblir un test pour faire passer la correction.
- Ignorer une contradiction avec une décision humaine.
- Accepter un ajout inutile au nom de la « qualité ».
