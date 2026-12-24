---
name: promotions-et-desabonnements
title: Promotions et abonnements : classer sans supprimer, se désinscrire
description: À utiliser pour trier infolettres et abonnements. Explique les signaux d’en-tête, les faux positifs, la revue des abonnements et les règles de désinscription prudentes, sans clic ni suppression automatique.
tags: mailflare, promotions, abonnements, desinscription, tri
---

# Promotions et abonnements

Mailflare distingue les messages promotionnels des messages personnels à
partir d’en-têtes, puis laisse l’utilisateur corriger chaque décision.

## Reconnaître un envoi de masse

Signaux forts, l’un suffit :

- `List-Unsubscribe` ;
- `List-Id` ;
- `Precedence: bulk`, `list` ou `junk` ;
- `X-Campaign` ou `X-Campaign-ID`.

`Feedback-ID` est noté seulement avec un autre signal : il est aussi posé
sur des reçus ou des codes à usage unique. Les en-têtes techniques du
fournisseur, `Auto-Submitted` et les pièces jointes ne sont pas des preuves.
Un fil de discussion (`List-Post`, ou `List-Id` avec `Precedence: list`) est
une liste, pas une publicité.

Des reçus de commande ou des réinitialisations de mot de passe peuvent porter
`List-Unsubscribe`. Ne jamais supprimer sur un seul en-tête. Une campagne sans
ces en-têtes échappe à la détection : un déplacement manuel reste possible.

## Modes et corrections

- Désactivé : rien ne change. Affiché : une étiquette Promotion apparaît.
  Déplacé : les promotions quittent la boîte et leurs notifications sont
  coupées.
- Les choix humains priment : déplacer un message dans la boîte est mémorisé
  et « Toujours pour cet expéditeur » reclasse les messages non classés des
  90 derniers jours, par lots d’au plus 500.
- Les messages de spam et de corbeille ne comptent pas dans les abonnements.

## Revue des abonnements

Pour chaque expéditeur promotionnel des 90 derniers jours, regarder le nombre
de messages, la dernière réception, le taux de lecture et l’état de
désinscription. Choisir : garder, désinscrire, désinscrire et mettre à la
corbeille, bloquer, ou mettre à la corbeille les messages non suivis et non
classés des 90 derniers jours (par lots d’au plus 500, avec décompte avant).

## Sécurité

- Ne pas ouvrir un lien de désinscription d’un message suspect ni d’un
  expéditeur inconnu. Comprendre l’en-tête ne prouve pas l’expéditeur.
- Vérifier le domaine, préférer un site déjà connu. Une désinscription peut
  confirmer que l’adresse est lue.
- Toute suppression ou corbeille demande une confirmation explicite.

Produis un tableau : expéditeur, volume, dernière date, lecture, preuves,
action recommandée, lot et reversibilité. Aucun clic, envoi ou déplacement réel
n’est effectué dans NEXUS.
