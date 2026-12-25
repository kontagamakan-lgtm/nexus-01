---
name: donnees-et-sources
title: Données et sources : dater, vérifier et ne jamais inventer un prix
description: À utiliser avant toute analyse de marché. Contrôle provenance, fraîcheur, unités, fuseaux, ajustements, données manquantes et réponses partielles, sans appel réseau ni valeur synthétique présentée comme réelle.
tags: autohedge, donnees, sources, qualite, fuseaux
---

# Données et sources

AutoHedge s’appuie sur des données de marché et prévoit des réponses
partielles en cas d’erreur. Cette fiche adapte ces contrôles à des fichiers
locaux fournis par l’utilisateur. Aucun outil de cet agent ne va chercher un
prix en ligne.

## Fiche source pour chaque jeu de données

- **Origine** : nom du fichier ou de la source déclarée, export ou note.
- **Date de récupération** et date de dernière observation. Les séparer.
- **Fuseau horaire** : UTC, heure de Paris ou autre. Convertir avant de
  comparer des séries.
- **Fréquence** : minute, heure, jour, semaine. Ne pas mélanger sans agrégation.
- **Unité et devise** : nombre d’actions, montant, satoshis, tokens, devise de
  cotation. Attention aux décimales et aux facteurs 100 ou 1000.
- **Ajustements** : splits, dividendes, changements de contrat, symbole
  renommé. Dire si les prix sont ajustés.
- **Couverture** : actifs présents ou absents, période, jours fériés, trous.

## Contrôles qualité

1. **Doublons et trous** : repérer lignes répétées, dates manquantes, prix à
   zéro ou constant. Ne pas interpoler sans le signaler.
2. **Valeurs aberrantes** : vérifier l’unité avant de conclure à un krach ou
   à un pic. Un prix multiplié par 100 est souvent une erreur de colonne.
3. **Réponses partielles** : si une source est limitée ou tronquée, l’écrire.
   Distinguer « absence de donnée » et « absence d’événement ».
4. **Données synthétiques** : un prix de repli, un scénario ou une moyenne
   simulée doit être étiqueté comme tel. Ne jamais mélanger synthétique et
   observé dans un même calcul sans séparation claire.
5. **Horodatage des décisions** : pour une simulation, utiliser seulement ce
   qui était connu à l’instant simulé. Une donnée publiée après ne compte pas.
6. **Traçabilité** : conserver le nom du fichier, la ligne ou la plage lue,
   et la version du document quand elle existe.

## Signaux d’alerte

- Source unique non datée utilisée pour un chiffre clé.
- Deux sources qui donnent le même chiffre mais se copient l’une l’autre.
- Réseau social présenté comme fait vérifié.
- Données de marché sans volume ni liquidité.
- Identifiant ambigu : deux actifs qui partagent le même nom abrégé.

## Sortie attendue

Tableau des sources avec date, couverture, qualité et limites ; liste des
données manquantes ; décision explicite : analysable, partiellement analysable
ou non analysable. Rappeler qu’aucune vérification en direct n’a été faite et
qu’aucun prix n’a été inventé.
