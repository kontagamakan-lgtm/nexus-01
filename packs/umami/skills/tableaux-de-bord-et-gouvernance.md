---
name: tableaux-de-bord-et-gouvernance
title: Tableaux de bord et gouvernance : montrer peu, partager sûrement
description: À utiliser pour concevoir un tableau de bord ou encadrer l’accès aux analyses. Relie questions, filtres, segments, annotations et droits, avec partage assaini et conservation minimale.
tags: umami, tableau-de-bord, gouvernance, acces
---

# Tableaux de bord et gouvernance

Umami propose des tableaux de bord, des rapports partageables, des filtres et
segments, des annotations et des rôles. Cette compétence transpose ces idées
en gouvernance documentaire pour NEXUS-01, sans compte, serveur, API ni partage
public automatique.

## Concevoir un tableau de bord

1. Commence par une question décisionnelle, pas par un graphique.
2. Limite le nombre d’indicateurs et indique pour chacun la définition, la
   période, le filtre et la source.
3. Sépare vue d’ensemble, acquisition, parcours, conversion, rétention, qualité
   et revenus quand ces axes existent.
4. Affiche les effectifs et les périodes incomplètes. Utilise « non mesuré »
   au lieu d’inventer zéro.
5. Ajoute des annotations datées pour les déploiements, campagnes et pannes.

## Filtres, segments et comparaisons

Un filtre restreint une population ou une période. Un segment nommé regroupe
des conditions réutilisables ; documente sa définition et sa version. Un
changement de segment peut changer tous les chiffres : garde l’ancienne
définition pour comparer. Compare des périodes de même longueur et signale
les jours fériés, les week-ends et les jours incomplets.

## Accès et partage

Principe du moindre privilège : lecture seule par défaut, accès nominatif
selon le besoin, export limité aux colonnes utiles, aucun export de données
personnelles. Ne crée pas de compte, de mot de passe, de second facteur, de
clé d’API ni de lien public dans NEXUS-01. Ne partage jamais un tableau de
bord sans vérifier qu’il ne révèle ni secrets, ni courriels, ni segments
minuscules permettant de reconnaître une personne.

## Conservation et livrable

Fixez une durée de conservation, un propriétaire et une date de revue. Rends
un plan de tableau de bord : question, indicateur, définition, filtre, source,
visualisation, limite et destinataire. Ajoute une matrice d’accès et une
checklist de partage. Aucun droit nouveau n’est accordé par le pack.
