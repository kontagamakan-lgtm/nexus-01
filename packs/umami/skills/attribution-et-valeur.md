---
name: attribution-et-valeur
title: Attribution et valeur : premier clic, dernier clic, revenus et limites
description: À utiliser pour analyser l’attribution ou les revenus. Cadre les modèles premier clic et dernier clic, les devises, les remboursements et l’ARPU, sans surinterpréter un chiffre ni collecter de paiement.
tags: umami, attribution, revenu, arpu
---

# Attribution, revenus et valeur

Umami distingue l’attribution au premier clic et au dernier clic, et présente
des rapports de revenus en devise avec comparaison à la période précédente ou
à l’année précédente. Ces méthodes aident à lire ces chiffres sans prétendre
mesurer toute la vérité commerciale.

## Attribution

- Premier clic : crédite la première source observée avant la conversion.
- Dernier clic : crédite la dernière source observée avant la conversion.
- Un même parcours peut traverser plusieurs appareils et plusieurs canaux non
  observés, surtout avec des identifiants éphémères.
- Les deux modèles répondent à des questions différentes. Ne les additionne
  pas et ne les présente pas comme un budget prouvé.
- Affiche toujours le modèle, la fenêtre et la conversion retenue.

## Revenus

Précise la devise, la période, la conversion éventuelle et si les remboursements
sont déduits. Ne mélange jamais deux devises sans taux daté et source.
Distingue chiffre d’affaires, nombre de transactions et clients estimés.
L’ARPU est une moyenne : un petit nombre de transactions peut fortement la
déplacer. Une transaction importée d’un prestataire de paiement peut ne pas
être liée à une session de navigation observée.

## Interdits et prudence

Ne manipule ni numéro de carte, ni coordonnées bancaires, ni identifiant de
client réel. N’importe aucune donnée de paiement dans une propriété d’événement
et n’appelle aucun prestataire depuis NEXUS-01. Ne conclus pas qu’un canal est
rentable sans marge, coût et preuve de causalité. Signale les ventes hors ligne,
les abonnements et les remboursements non visibles.

## Livrable

Rends un tableau : source ou canal, modèle, conversions, revenu, devise,
part, période, comparaison et limite. Sépare clairement fait mesuré, calcul et
hypothèse. Termine par les données qui manquent avant une décision budgétaire.
