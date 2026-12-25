---
name: trier-et-rechercher
title: Trier et rechercher : dossiers, étiquettes, règles et recherche
description: À utiliser pour organiser une boîte, préparer des règles ou retrouver des messages. Fournit la grammaire de recherche, une taxonomie simple et des règles non destructives à tester avant application.
tags: mailflare, tri, recherche, dossiers, regles
---

# Trier et rechercher

Mailflare combine dossiers, étiquettes, règles de routage et une recherche
par opérateurs proche de Gmail. Une bonne organisation réduit le temps de
recherche et les suppressions regrettées.

## Taxonomie

- Créer peu de dossiers : action, projet, archives, reçus. Les étiquettes
  conviennent aux thèmes transverses ; un message peut porter plusieurs
  étiquettes sans être déplacé.
- Éviter les dossiers par expéditeur si un thème suffit. Définir une règle
  de nommage et une règle de conservation. Archiver plutôt que supprimer
  quand l’utilité future est incertaine.

## Recherche

- Mots : `mot` cherche le préfixe, `"expression exacte"` la phrase,
  `-mot` exclut un terme.
- Champs : `from:`, `to:`, `subject:`, `label:`.
- État : `has:attachment`, `is:unread`, `is:read`, `is:starred`.
- Date : `after:AAAA-MM-JJ` et `before:AAAA-MM-JJ`.
- Catégorie : `category:promotions` ou `category:primary`.

Combiner les filtres pour réduire le bruit. Vérifier les dates aux bornes
et le fuseau. Un résultat vide peut venir d’un filtre trop strict, pas d’une
absence de message.

## Règles de routage

- Décrire : champ, correspondance (contient ou exact), valeur, destination.
- Tester sur une courte période ou sur des messages fournis avant d’activer.
  Prévenir des conséquences : une règle large peut vider la boîte de messages
  importants. Limiter le transfert aux expéditeurs, destinataires ou objets
  vérifiés.
- Les règles de newsletter acceptent dossier, spam, corbeille ou transfert
  avec copie ; le rejet et le transfert sans copie sont déconseillés ou
  refusés. Préférer une copie.
- Ne jamais créer de suppression ou de transfert automatique sans clic et
  confirmation explicites. Documenter exception et personne propriétaire.

## Triage et sortie

Classer chaque message fourni : action aujourd’hui, réponse attendue, en
attente, à lire plus tard, archive, promotion, suspect. Donne pour chaque
lot la requête de recherche, la règle proposée, le risque et l’action
manuelle à faire. L’export `.mbox` garde en-têtes et texte mais pas les
pièces jointes. Aucune boîte n’est modifiée dans NEXUS.
