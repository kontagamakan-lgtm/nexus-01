---
name: carte-actifs-preuve
title: Carte des actifs et des preuves : relier chaque constat au bon objet
description: À utiliser pour organiser localement les actifs examinés et leurs preuves. Adapte les deux graphes d’ARTEX en notes Markdown liées, sans base de données ni découverte réseau.
tags: securite, actifs, preuves, carte
---

# Carte locale des actifs et des preuves

ARTEX relie un graphe d’actifs à un graphe d’exploration. Dans NEXUS-01, garde
une carte Markdown ou une fiche de mémoire projet. Ne crée pas de base de
données, ne fais pas de découverte réseau et ne collecte aucun trafic.

## Graphe des actifs

Liste seulement les objets autorisés observés :

- Fichier ou dépôt local, avec chemin relatif et date.
- Domaine ou page publique, avec l’adresse lue et la date.
- Service ou compte décrit explicitement par l’utilisateur.
- Relation entre eux : contient, appelle, expose, dépend de.

## Graphe des preuves

Pour chaque examen, note :

- Objectif de la vérification et actif concerné.
- Action observée, sortie exacte et court extrait.
- Fait observé ou hypothèse, avec niveau de confiance.
- Contre-preuve ou absence de preuve.
- Conclusion : constat, piste ou non concluant.
- Date, source et auteur de l’observation.

## Liaison

Chaque preuve pointe vers un actif par son identifiant ou son chemin. Chaque
actif indique les vérifications dont il a fait l’objet. Une preuve sans actif
reste une observation isolée ; un actif sans preuve reste non examiné.

## Limites

Aucun résultat de scan externe n’est intégré. Ne recopie pas de données
personnelles ou de secrets. Préfère un identifiant ou une empreinte à une
valeur sensible.
