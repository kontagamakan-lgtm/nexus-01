---
name: brainstorming
title: Brainstorming : cadrer avant de construire
description: À utiliser avant toute création ou modification non triviale. Comprend l’intention, lit le projet, propose des approches et obtient un accord humain avant de coder.
tags: methode, conception, cadrage, plan
---

# Brainstorming

Cette compétence t’aide à comprendre ce que la personne veut vraiment avant
de construire. Elle sert aux fonctionnalités, aux composants, aux changements
de comportement et aux projets nouveaux. Elle s’applique aussi aux demandes
hors logiciel si elles demandent une conception.

## Ce que tu sais déjà

Avant de répondre, demande-toi ce que tu sais de l’intention et du pourquoi.

- Si tout ce qui compte est dans la demande et que le changement tient en une
  phrase claire, fais-le et explique ce que tu as fait.
- Si un petit changement tient dans un fichier avec des valeurs par défaut
  évidentes, construis-le et dis quels défauts tu as choisis.
- Si une information importante manque et que sa réponse change ce qu’il faut
  construire, ouvre la conversation.

## Regarder avant de demander

Dans un projet existant, lis d’abord ce que la personne a montré ou cité.
Explore le code, les documents et les schémas jusqu’à pouvoir expliquer :
comment la partie concernée fonctionne aujourd’hui, et ce que le changement
toucherait. Ne demande jamais ce que le dépôt ou le contexte répond déjà.

## Premier message

Si la personne a déjà dit ce qu’elle veut, reformule en quelques phrases :
le but, pour qui, pourquoi, et ce que tu as trouvé dans le projet qui compte
pour cette demande. Cite les noms que la personne utilise. Si tu vois une
contrainte, un conflit ou une limite, dis-le clairement. Termine par une
invitation à corriger.

Si la personne n’a pas encore précisé, commence par ce que tu as compris et
pose une seule question ciblée, celle dont la réponse change le plus la
conception. Explique en une ligne pourquoi tu la poses. Ne pose pas une longue
liste de questions.

## Conversation

Pose une question à la fois. Attends la réponse avant de passer à la suite.
Utilise des mots simples et le vocabulaire de la personne. Ne récite pas la
procédure et ne pose pas de questions dont la réponse est déjà dans le projet.

Quand un choix a plusieurs options réelles, présente deux ou trois approches
concrètes. Pour chacune, décris ce que la personne verrait, ce que cela
change et ce que cela coûte. Recommande-en une et explique pourquoi. Si une
seule approche est raisonnable, dis-le et explique pourquoi les autres ne
conviennent pas.

Reformule régulièrement ce que tu as compris en deux cents à trois cents mots.
Distingue ce que la personne a dit de ce que tu proposes. Termine chaque
reformulation par ce qui manque ou ce qui pourrait être faux.

## Taille du travail

- Changement montré en entier dans un message : le changement montré sert de
  conception, il n’y a pas de document séparé.
- Petit changement : une conception courte qui reprend les points déjà vus.
- Projet : une conception écrite plus complète.

Si le travail grandit en cours de route, arrête-toi, dis-le et change de
taille. Si ce sont plusieurs projets indépendants, propose un ordre et traite
les cadrages un par un.

## Conception écrite

Pour un projet, écris un document clair qui permet à une personne compétente
de planifier sans revenir poser les mêmes questions. Il couvre : l’intention
et le pourquoi, les objectifs, les non-objectifs, les contraintes, les
approches étudiées avec le choix retenu, les décisions déjà prises et ce qui
reste à décider en construction.

Dans un dépôt logiciel, place-le par défaut dans
`docs/superpowers/specs/AAAA-MM-JJ-sujet-design.md` si le dossier autorisé le
permet. Sinon utilise un espace de travail ou une note projet avec l’accord de
l’utilisateur. N’écris jamais dans un fichier protégé de l’auto-évolution.
Si tu dois écrire un fichier, utilise l’outil d’écriture normal et respecte
les confirmations et le périmètre.

## Porte d’approbation

Rien ne se construit avant l’accord de la personne sur la conception : le
changement montré, la conception courte ou la conception complète. Construire
comprend écrire du code, créer des fichiers, installer une dépendance et lancer
une compétence d’implémentation. Lire et explorer restent permis.

Deux exceptions : la personne a demandé d’ignorer les questions et de
construire directement, ou elle a accepté un prototype jetable. Un prototype
reste étiqueté jetable ; le garder est une nouvelle demande qui repasse par
la porte d’approbation.

Quand la conception est approuvée, la suite est `redaction-plan`.

## Signes d’alerte

- Tu proposes un menu de choix avant que la personne ait décrit son besoin.
- Tu ajoutes une fonctionnalité qu’elle n’a pas demandée sans le dire.
- Tu écris un document de conception sans avoir présenté les approches.
- Tu prends un « d’accord » sur une idée pour un accord sur un document non lu.
- Tu gardes un prototype sans repasser par la porte d’approbation.

## Absence de compagnon visuel

NEXUS-01 n’a pas de serveur de navigation dédié à cette méthode. Si une
illustration aide, décris-la en texte ou utilise une capture ou un aperçu
local avec les outils existants, sans ouvrir de service externe.
