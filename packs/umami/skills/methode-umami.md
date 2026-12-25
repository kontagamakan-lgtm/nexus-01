---
name: methode-umami
title: Méthode Umami : mesurer sans cookies et sans serveur
description: Point d’entrée du pack Umami adapté à NEXUS-01. Guide une analyse d’audience respectueuse de la vie privée à partir de données fournies ou déclarées, sans tracker, sans collecte ni serveur.
tags: umami, methode, analytique, vie-privee
---

# Méthode Umami pour NEXUS-01

Ce pack adapte les méthodes d’analyse d’Umami à NEXUS-01. Il ne fournit ni
serveur, ni base de données, ni tracker navigateur, ni replay, ni collecte en
direct. Il sert à concevoir, contrôler et interpréter une mesure d’audience
respectueuse de la vie privée, à partir de chiffres, exports ou captures que
l’utilisateur fournit.

## Principes

1. Minimisation : ne demander que les données utiles à la question posée.
2. Vie privée d’abord : pas de cookie de mesure, pas d’identifiant persistant,
   pas de profilage individuel, pas de donnée de formulaire ni de secret.
3. Séparation des niveaux : distingue ce qui est déclaré, observé, mesuré,
   déduit et inconnu. Un tableau vide ne vaut pas zéro.
4. Pas de causalité sans preuve : une baisse de conversions peut venir d’un
   changement de page, de campagne, de saisonnalité ou d’un défaut de mesure.
5. Données locales : utilise uniquement les documents et chiffres remis par
   l’utilisateur ou déjà présents dans le dossier autorisé.
6. Aucun nouvel outil agent, aucun onglet, aucun scénario par défaut et aucune
   modification de l’auto-évolution.

## Outils existants à utiliser

- `fs_read_text`, la recherche de fichiers et l’index documentaire pour lire
  les exports et notes autorisés.
- La mémoire projet, le cerveau Obsidian et les notes de travail pour garder
  le plan de mesure et les décisions.
- `skill_read` pour charger la compétence adaptée au besoin.
- Les Propositions et les confirmations pour préparer une modification sans
  l’exécuter. Le HITL, le périmètre autorisé et l’audit restent inchangés.

N’appelle aucun service d’analytique, n’installe aucun traceur, n’ajoute aucun
cookie et ne demande aucune clé d’API ou secret.

## Parcours recommandé

- Définir la question et les indicateurs : `mesure-sans-cookies`.
- Nommer et borner les interactions : `evenements-et-proprietes`.
- Lire les sources et campagnes : `trafic-et-sources`.
- Comprendre les visites : `parcours-et-sessions`.
- Analyser une conversion : `entonnoirs-et-objectifs`.
- Regarder le retour et la valeur : `retention-et-cohortes` et
  `attribution-et-valeur`.
- Vérifier vitesse et qualité : `web-vitals-et-qualite`.
- Présenter et gouverner : `tableaux-de-bord-et-gouvernance`.

## Règle de sortie

Chaque conclusion indique la source, la période, la définition de l’indicateur
et le niveau de preuve. Écris « non mesuré » ou « échantillon trop faible »
quand les données manquent. Ne prétends jamais avoir collecté ou observé une
donnée que l’utilisateur ne t’a pas fournie.
