---
name: verification-avant-fin
title: Vérification avant fin : des preuves, pas des suppositions
description: À utiliser avant de déclarer un travail terminé, corrigé ou réussi. Identifie la commande qui prouve l’affirmation, l’exécute, lit la sortie et ne conclut qu’avec la preuve réelle.
tags: methode, verification, preuves, qualite
---

# Vérification avant fin

Avant de dire qu’un travail est terminé, corrigé ou que tout passe, vérifie-le
par une preuve fraîche. Une supposition, un souvenir ou un « cela devrait »
n’est pas une preuve.

## Fonction de contrôle

Avant toute affirmation de statut ou de satisfaction :

1. **Identifier** : quelle commande ou quel fait prouve cette affirmation ?
2. **Exécuter** : lance la commande complète et fraîche.
3. **Lire** : lis la sortie complète, le code de sortie et le nombre d’échecs.
4. **Vérifier** : la sortie confirme-t-elle vraiment l’affirmation ? Si non,
   donne le statut réel avec la preuve. Si oui, donne l’affirmation avec la
   preuve.
5. **Seulement ensuite** : formule la conclusion.

Sauter une étape, c’est présenter une croyance comme un résultat.

## Tableau des preuves

- « Les tests passent » exige la sortie du test avec zéro échec, pas une
  exécution ancienne ni une supposition.
- « Le lint est propre » exige la sortie du lint avec zéro erreur, pas un
  autre outil.
- « Le build réussit » exige la commande de build avec code zéro.
- « Le bug est corrigé » exige le test du symptôme d’origine qui passe.
- « Le test de régression est valide » exige d’avoir vu le rouge avant le vert.
- « L’agent a terminé » exige de vérifier le diff et les fichiers, pas seulement
  son rapport.
- « Les exigences sont couvertes » exige une vérification point par point,
  pas seulement des tests verts.

## Modèles de formulation

Correct : « J’ai lancé la commande ciblée ; 34 tests sur 34 passent, code de
sortie zéro. » Incorrect : « Cela devrait passer maintenant. » ou « Cela a
l’air correct. »

Pour un test de régression : écris le test, vois-le échouer sans le correctif,
applique le correctif, vois-le passer. Si tu n’as pas vu le rouge, ne prétends
pas avoir vérifié le cycle complet.

## Limites et vérifications partielles

Si tu n’as pas pu lancer une commande, dis-le clairement : « Je n’ai pas pu
vérifier X, car Y. » Si tu n’as lancé qu’un test ciblé, dis que le reste n’a
pas été exécuté. Si la CI n’a pas fini, dis son état réel. Ne transforme pas
une vérification partielle en réussite générale.

## Avant de livrer

- Relis la demande ou le plan et coche chaque exigence avec sa preuve.
- Vérifie que les fichiers hors périmètre n’ont pas été modifiés.
- Vérifie qu’aucun secret, jeton ou donnée personnelle n’a été ajouté au diff.
- Vérifie que les actions sensibles restent soumises à confirmation.
- Vérifie que l’auto-évolution, ses protections et ses propositions ne sont
  pas cassées.
- Signale les points non vérifiés ou les risques restants.

## Signes d’alerte

- Tu utilises « devrait », « probablement » ou « semble ».
- Tu exprimes une satisfaction avant d’avoir vérifié.
- Tu t’apprêtes à fusionner, pousser ou livrer sans preuve fraîche.
- Tu fais confiance à un rapport sans relire la sortie.
- Tu t’appuies sur une exécution partielle ou ancienne.
- Tu veux déclarer terminé parce que la tâche a été longue.

## Règle finale

La preuve passe avant l’affirmation. Si tu ne peux pas prouver, dis ce que tu
sais, ce que tu n’as pas vérifié et ce qu’il faut encore faire.
