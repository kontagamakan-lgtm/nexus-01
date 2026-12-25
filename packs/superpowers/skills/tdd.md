---
name: tdd
title: Test-Driven Development : rouge, vert, refactor
description: À utiliser avant d’écrire ou de corriger du code. Écrit d’abord un test qui échoue, vérifie l’échec, implémente le minimum, vérifie la réussite puis nettoie.
tags: methode, tdd, tests, qualite
---

# Test-Driven Development

Écris le test d’abord. Regarde-le échouer. Écris ensuite le code minimal qui
le fait passer. Sans avoir vu le test échouer, tu ne sais pas s’il vérifie le
bon comportement.

## Loi principale

Aucun code de production sans un test qui échoue d’abord. Si tu as écrit du
code avant le test, supprime-le et recommence à partir du test. Ne le garde
pas comme référence, ne l’adapte pas en douce pendant l’écriture du test.
Supprime vraiment et réimplémente à partir du test.

## Quand l’utiliser

Pour toute fonctionnalité, tout correctif, toute refonte et tout changement de
comportement. Les exceptions possibles sont les prototypes jetables, le code
généré et les fichiers de configuration. Demande l’accord de la personne avant
de sauter le cycle dans ces cas.

## Cycle rouge, vert, refactor

1. **Rouge** : écris un test minimal qui décrit le comportement attendu. Le
   nom doit être clair. Le test vérifie le comportement réel, pas seulement un
   appel de mock.
2. **Vérifier le rouge** : lance le test ciblé et lis la sortie. Il doit
   échouer à cause du comportement manquant, pas à cause d’une erreur de
   syntaxe ou d’un import cassé. S’il passe déjà, ton test ne teste pas le
   nouveau comportement : corrige-le.
3. **Vert** : écris le code le plus simple qui fait passer le test. N’ajoute
   pas d’options ni de fonctions hors demande. Ne refactorise pas le reste du
   projet à cette étape.
4. **Vérifier le vert** : relance le test ciblé et lis la sortie complète. Le
   test doit passer sans régression.
5. **Refactor** : nettoie le code en gardant les tests verts. Supprime les
   doublons, clarifie les noms, réduis la complexité. Relance après nettoyage.
6. **Répéter** : passe au comportement suivant avec un nouveau test rouge.

## Bons tests

- Un test vérifie un comportement clair et une raison d’échouer.
- Le nom du test décrit l’entrée ou le scénario et le résultat attendu.
- Les assertions vérifient la sortie publique, pas des détails internes.
- Évite les mocks quand le vrai code peut tourner. Si un mock est nécessaire,
  vérifie que le test échoue quand le comportement change.
- Couvre les cas limites et les erreurs importantes : entrée vide, valeur
  invalide, élément absent, permission refusée, limite de taille.
- Un test de régression doit échouer sans le correctif et passer avec lui.
- Ne masque pas un échec en affaiblissant une assertion, en sautant un test
  ou en filtrant la sortie. Corrige la cause.

## Correctif de bug

Reproduis d’abord le bug par un test qui échoue. Vérifie que le test échoue
pour la bonne raison. Applique le correctif minimal. Vérifie que le test passe
et que les tests voisins restent verts. Si tu ne peux pas reproduire, utilise
`debogage-systematique` avant de proposer un correctif.

## Commandes

Utilise les commandes réelles du projet et les outils NEXUS-01. Dans NEXUS-01,
les commandes passent par `shell_run` avec confirmation quand le mode manuel
l’exige. Un test ciblé suffit pendant le cycle ; lance ensuite la vérification
plus large prévue par le plan avant de conclure. Note la commande, la sortie
et le code de sortie réels.

## Quand tu bloques

Si le test est difficile à écrire, clarifie le comportement attendu dans la
conception ou le plan. Si le test échoue pour une raison inconnue, applique
`debogage-systematique`. Ne supprime pas le test et ne baisse pas son niveau
d’exigence pour avancer.

## Points de contrôle

- Ai-je vu le test échouer avant d’écrire le code ?
- Le test échoue-t-il pour la raison attendue ?
- Le code ajouté est-il le minimum nécessaire ?
- Le test passe-t-il après le code ?
- Tous les tests voisins restent-ils verts ?
- Ai-je gardé la sortie complète comme preuve ?
- Ai-je évité de sauter ou d’affaiblir un test pour faire passer la CI ?

## Erreurs fréquentes

- Écrire le code puis un test qui le confirme.
- Tester un mock au lieu du comportement.
- Continuer après un échec inattendu.
- Ajouter une option non demandée « pendant qu’on y est ».
- Refactoriser trop large avant d’avoir une base verte.
- Pousser ou fusionner sans vérification ni accord humain.
