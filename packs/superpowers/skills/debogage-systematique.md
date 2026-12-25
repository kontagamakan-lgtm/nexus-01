---
name: debogage-systematique
title: Débogage systématique : cause racine avant correctif
description: À utiliser devant tout bug, test rouge ou comportement inattendu avant de proposer un correctif. Reproduit, trace la cause racine, teste une hypothèse puis corrige à la source.
tags: methode, debug, tests, qualite
---

# Débogage systématique

Ce n’est pas un problème de vitesse, c’est un problème de compréhension. Ne
propose pas de correctif avant d’avoir une cause racine appuyée par des
preuves.

## Loi principale

Aucun correctif sans enquête. Reproduis, observe, trace les données et teste
une hypothèse. Changer une ligne au hasard peut faire disparaître le symptôme
sans corriger la cause.

## Phase 1 : enquêter sur la cause racine

### Lire l’erreur réelle

Lis le message complet, la pile d’appels, le code de sortie et les journaux
utiles. Ne t’arrête pas au premier mot-clé. Vérifie l’état des fichiers et les
changements récents.

### Reproduire de façon fiable

- Quelles sont les étapes exactes ?
- Le bug arrive-t-il toujours ou seulement dans certaines conditions ?
- Quel est le résultat attendu et quel est le résultat observé ?
- Quelle est la plus petite entrée qui déclenche le problème ?

Si la reproduction est impossible, dis-le et récolte davantage de données.
N’invente pas un correctif sans reproduction ou sans preuve forte.

### Vérifier les changements récents

Regarde le diff, les commits ou les fichiers modifiés, les dépendances et la
configuration. Un changement récent n’est pas forcément la cause, mais c’est
un point d’enquête utile.

### Tracer les données entre composants

Quand plusieurs couches participent, observe les entrées et sorties à chaque
frontière utile. N’ajoute pas d’instrumentation qui expose des secrets ou des
données personnelles. Vérifie seulement ce qui permet de localiser la couche
qui casse. Retire l’instrumentation temporaire après l’enquête.

### Remonter jusqu’à la source

Quand une valeur est mauvaise, demande d’où elle vient, qui l’a appelée avec
cette valeur et où elle est devenue mauvaise. Corrige à la source, pas seulement
chez l’appelant ou dans l’affichage.

## Phase 2 : analyser les motifs

Trouve un exemple qui fonctionne dans le même dépôt ou la même famille de
code. Compare ligne à ligne, configuration et dépendances. Liste les
différences, même celles qui paraissent anodines. Lis l’implémentation de
référence en entier au lieu d’en deviner le comportement.

## Phase 3 : formuler une hypothèse et la tester

Formule une seule hypothèse précise : « Je pense que X est la cause parce
que Y. » Écris-la. Fais le plus petit changement ou la plus petite expérience
qui la teste. Une seule variable à la fois. Si le résultat confirme
l’hypothèse, passe à la correction. Sinon, formule une nouvelle hypothèse sans
empiler des correctifs au hasard.

## Phase 4 : corriger et vérifier

1. Écris ou ajuste le test qui reproduit le bug et vérifie qu’il échoue.
2. Applique le correctif minimal à la source.
3. Lance le test ciblé et vérifie qu’il passe.
4. Relance les tests voisins pour détecter une régression.
5. Ajoute une défense utile si le même type d’erreur peut revenir : validation
   à l’entrée, borne, nettoyage ou message clair. Ne masque pas l’erreur.
6. Retire l’instrumentation temporaire et vérifie le diff.
7. Utilise `verification-avant-fin` avant de conclure.

## Attente au lieu d’un délai arbitraire

Si le code attend qu’un état change, préfère une condition observable ou un
rappel à une temporisation arbitraire. Si un délai est vraiment nécessaire,
borne-le et explique pourquoi. Un test qui dort trop longtemps risque d’être
fragile ou lent.

## Défense en profondeur

Quand une barrière importante échoue, cherche aussi la barrière suivante qui
aurait pu limiter l’impact. Corrige la cause première et renforce la validation
à la frontière concernée, sans dupliquer inutilement la même règle partout.

## Si l’enquête ne trouve pas de cause

Ne prétends pas avoir corrigé si tu n’as pas compris. Dis ce qui a été éliminé,
ce qui n’a pas pu être observé, les données manquantes et l’hypothèse la plus
probable. Demande l’information nécessaire ou propose une expérience
diagnostique sûre.

## Signes d’alerte

- Tu proposes un correctif sans avoir reproduit.
- Tu changes plusieurs choses à la fois.
- Tu ajoutes un try/catch qui avale l’erreur pour faire passer le test.
- Tu augmentes un délai pour masquer une course.
- Tu modifies un test pour qu’il accepte le bug.
- Tu affirmes que c’est corrigé sans relire la sortie réelle.
