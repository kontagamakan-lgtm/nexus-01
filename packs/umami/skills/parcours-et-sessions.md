---
name: parcours-et-sessions
title: Parcours et sessions : entrées, sorties et étapes utiles
description: À utiliser pour analyser des sessions ou des parcours. Définit les fenêtres, distingue rebond et sortie, lit les parcours déclarés et évite de confondre corrélation et causalité.
tags: umami, parcours, session, navigation
---

# Parcours et sessions

Umami regroupe les actions en sessions et propose des vues de parcours. Dans
NEXUS-01, ces méthodes servent à interpréter des données fournies, sans
enregistrer aucune visite ni aucune session réelle.

## Définitions

- Session : suite d’actions d’un même visiteur dans une fenêtre d’inactivité,
  éventuellement renouvelée par une source de campagne.
- Rebond : session avec une seule action selon la définition retenue. Un
  contenu long et utile peut produire un rebond sans mauvaise expérience.
- Sortie : dernière page ou action d’une session. Ce n’est pas toujours la
  page qui a déçu.
- Durée : temps entre la première et la dernière action. Une session très
  courte peut refléter une lecture rapide ou une fuite de chargement.

## Lire un parcours

1. Fixe le point de départ : page d’entrée, événement ou campagne.
2. Choisis un nombre borné d’étapes et regroupe les actions comparables.
3. Observe les embranchements majoritaires et les boucles.
4. Compare entrants et sortants, sans attribuer une intention à une personne.
5. Regarde aussi les sessions sans étape suivante : c’est souvent le signal le
   plus utile.

## Prudence statistique

Avec de petits volumes, quelques visites déplacent fortement les
pourcentages. Signale les effectifs, non seulement les parts. Ne présente pas
un parcours majoritaire comme une obligation de conception. Ne déduis pas
qu’une étape a « causé » l’abandon : cherche un défaut de page, un délai, une
erreur, un changement de source ou une attente déçue.

## Livrable

Rends un tableau : étape, volume, part de l’étape précédente, abandon local,
observation, preuve et hypothèse à tester. Ajoute la définition de session
utilisée et les limites : identité approximative, navigateurs qui bloquent,
durée incomplète et absence de données individuelles. Aucun nouvel outil ni
aucun enregistreur de session n’est ajouté.
