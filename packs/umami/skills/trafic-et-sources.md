---
name: trafic-et-sources
title: Trafic et sources : pages, référents et campagnes UTM
description: À utiliser pour lire les pages vues, sources de trafic, référents et campagnes UTM. Normalise les libellés, sépare direct et référent inconnu, et évite les conclusions hâtives sur l’acquisition.
tags: umami, trafic, sources, utm, acquisition
---

# Trafic, sources et campagnes

Umami présente les pages vues, les sources et les campagnes. Cette méthode aide
à lire correctement les chiffres fournis, sans installer de mesure et sans
inventer les lignes manquantes.

## Définitions à fixer

- Page vue : chargement ou vue de page enregistré. Un rechargement peut
  compter une nouvelle page vue.
- Visiteur unique : estimation pseudonymisée sur une période, pas une personne
  certaine.
- Visite : ensemble d’actions d’un même visiteur pendant une fenêtre
  d’inactivité. La durée exacte dépend de la configuration retenue.
- Référent : provenance déclarée par le navigateur. Peut être absent.
- Direct : aucune source identifiable. Ce n’est pas forcément une saisie
  directe d’adresse : cela peut venir d’un favori, d’une application, d’un
  courriel ou d’un référent supprimé par la politique du navigateur.

## Campagnes UTM

Normalise `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` et
`utm_term` : minuscules, sans accents si nécessaire, séparateur unique, valeurs
issues d’un dictionnaire fermé. Un même canal ne doit pas apparaître en trois
variantes. Documente les règles de casse et de regroupement. Ne mets jamais de
donnée personnelle dans une URL UTM.

## Lecture utile

- Compare des périodes de même durée et signale les jours incomplets.
- Sépare la part directe, les référents, la recherche, les réseaux et les
  campagnes, sans classer un référent inconnu comme direct par défaut.
- Regarde les pages d’entrée et de sortie plutôt que le seul volume global.
- Signale les bondes brutales : déploiement, panne, changement de filtre,
  robots, campagne ou saisonnalité.
- N’affirme pas qu’un canal « apporte » des conversions sans preuve
  d’attribution adaptée.

## Livrable

Rends un tableau : canal ou regroupement, pages vues, visiteurs estimés,
visites, part, période, qualité de la source et commentaire. Ajoute les
libellés non normalisés, les trous de mesure et une question à vérifier avant
toute décision.
