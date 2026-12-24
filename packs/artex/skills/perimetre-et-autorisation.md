---
name: perimetre-et-autorisation
title: Périmètre et autorisation : rester dans le cadre accepté
description: À utiliser avant toute revue de sécurité. Fixe les actifs autorisés, les limites, les interlocuteurs et les priorités d’arrêt, sans présumer d’une autorisation.
tags: securite, perimetre, autorisation, cadre
---

# Périmètre et autorisation

Une revue de sécurité commence par une autorisation vérifiable. Ne présume
jamais que l’utilisateur possède un site, un serveur ou un compte. Demande une
confirmation explicite si le périmètre est ambigu.

## Fiche de périmètre

- Demandeur et objectif de la revue.
- Actifs autorisés : fichiers, dossiers, domaines, applications, comptes.
- Actifs exclus : production cliente, données personnelles, tiers, sous-domaines.
- Mode : lecture seule ou correction locale autorisée.
- Preuves acceptées : chemin, ligne, hash, capture ou sortie lisible.
- Contraintes : horaires, données sensibles, interdiction de charge réseau.
- Contacts et conditions d’arrêt.

## Règles

Ne lance aucun scan réseau, fuzzing, injection, force brute, interception ou
contournement d’authentification. N’utilise aucune adresse d’autrui sans
autorisation écrite. Ne demande ni n’affiche de secret. Si une action dépasse
le périmètre, arrête et explique la limite.

## Livrable

Rends un tableau court : actif, autorisation, mode d’examen, preuve attendue,
limite et statut. Termine par la première action sûre et bornée.
