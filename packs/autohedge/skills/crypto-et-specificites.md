---
name: crypto-et-specificites
title: Actifs numériques : identifiants, liquidité, réseau et garde
description: À utiliser pour analyser un actif numérique ou une place de marché crypto. Vérifie le bon identifiant, le réseau, la liquidité, les frais et les risques de contrat ou de garde, sans portefeuille ni transaction.
tags: autohedge, crypto, solana, liquidite, garde
---

# Actifs numériques : spécificités

AutoHedge vise notamment des actifs sur Solana et des données de jetons.
Cette fiche reprend les points de prudence utiles, sans connexion à une
blockchain, à un portefeuille ou à une plateforme d’échange.

## Identifier le bon actif

- Un symbole comme un nom abrégé peut désigner plusieurs jetons. Vérifier
  l’identifiant exact (adresse de contrat ou de mint) et le réseau.
- Comparer les informations fournies : nom, réseau, offre, liquidité, places
  où l’actif se trouve. En cas de doute, marquer « identité non confirmée ».
- Ne jamais utiliser une adresse tronquée pour conclure. Une adresse recopiée
  par un tiers est un vecteur fréquent d’erreur ou de fraude.

## Liquidité et microstructure

- Les places centralisées et décentralisées n’ont pas le même carnet, les
  mêmes horaires ni les mêmes frais. Le prix d’une place n’est pas toujours
  exécutable sur une autre.
- Sur une place décentralisée, le spread, la profondeur du pool, l’impact de
  prix, les frais de réseau et la priorité de transaction comptent. Un pool
  mince amplifie le slippage.
- Vérifier volumes, nombre de transactions et concentration des détenteurs.
  Un volume élevé peut être artificiel.
- Les stablecoins peuvent s’écarter de leur parité. Un rendement élevé cache
  souvent un risque de crédit ou de contrat.

## Risques propres

1. **Contrat** : droits de frappe, de gel, de changement de frais, de mise à
   jour. Un actif vérifié n’est pas forcément sûr.
2. **Réseau** : congestion, pannes, réorganisations, frais variables.
3. **Garde** : la perte d’une clé privée ou d’une phrase de récupération est
   généralement irréversible. Ce pack ne demande, n’affiche et ne stocke aucun
   de ces secrets.
4. **Contrepartie** : une plateforme peut geler les retraits, faire faillite
   ou modifier ses règles. AutoHedge utilisait une clé de portefeuille pour
   trader ; ce pack retire totalement cette capacité.
5. **Réglementation et fiscalité** : varient selon le pays et le moment.
   Signaler que l’utilisateur doit vérifier ses obligations.

## Sortie attendue

Fiche avec identifiant vérifié ou non, réseau, source et date, liquidité,
frais, risques de contrat et de garde, scénarios de stress, données
manquantes. Rappeler : aucune connexion de portefeuille, aucune signature,
aucune transaction, aucun conseil financier.
