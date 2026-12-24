---
name: mesure-sans-cookies
title: Mesure sans cookies : respecter la vie privée et la confiance
description: À utiliser pour cadrer une mesure d’audience respectueuse de la vie privée. Distingue consentement, signaux de respect, pseudonymisation et limites, sans tracker ni stockage local de session dans NEXUS-01.
tags: umami, vie-privee, consentement, mesure
---

# Mesure sans cookies

Umami mesure sans cookies publicitaires ni identifiant persistant. Cette
compétence transpose ses garde-fous en règles de conception et de vérification
pour un site ou une analyse, sans installer de code de suivi.

## Cadre à clarifier

- Finalité : audience agrégée, qualité de service, compréhension d’un parcours.
- Base de confiance : information claire, respect de la vie privée, et
  consentement lorsque le cadre applicable l’exige.
- Périmètre : domaines et chemins autorisés, jamais de collecte hors site.
- Durée : limite de conservation et suppression des exports devenus inutiles.
- Personnes : aucune mesure individuelle, aucun profilage, aucune revente.

## Garde-fous inspirés d’Umami

- Respecter le signal « Do Not Track » du navigateur quand il est pertinent.
- Ne pas stocker d’identifiant durable : préférer un sel rotatif côté mesure
  et une pseudonymisation éphémère pour estimer les visiteurs uniques.
- Filtrer les domaines autorisés pour éviter les envois parasites.
- Retirer la recherche et le fragment d’URL avant agrégation.
- Exclure les robots connus, les tests internes et les environnements de
  préproduction des indicateurs de production.
- Prévoir un filtrage avant export : jamais de courriel, nom, téléphone, mot
  de passe, jeton ou contenu de formulaire dans une propriété d’événement.
- Ne pas collecter les champs de paiement, les messages privés ni les données
  de santé ou d’orientation sexuelle, religieuse ou politique.

## Ce qui n’est pas dans NEXUS-01

NEXUS-01 ne pose aucun cookie, n’écrit aucun stockage local de session de
mesure, n’injecte aucun traceur dans une page et n’exploite aucun enregistreur
de session. Le pack ne fait que produire des règles et des analyses à partir
de données déjà disponibles.

## Livrable

Rends une fiche : finalité, données strictement nécessaires, données exclues,
base de confiance, durée de conservation, responsable et contrôles avant
partage. Termine par les risques résiduels et ce qui reste à faire confirmer
par l’utilisateur ou son conseil juridique.
