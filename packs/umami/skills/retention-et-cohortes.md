---
name: retention-et-cohortes
title: Rétention et cohortes : observer le retour sans pister les personnes
description: À utiliser pour analyser la rétention ou comparer des cohortes. Explique les fenêtres d’observation, les petits effectifs et la pseudonymisation, sans suivi individuel ni identifiant persistant.
tags: umami, retention, cohorte, fidelite
---

# Rétention et cohortes

Umami montre le retour des visiteurs et des cohortes agrégées. Une cohorte est
un groupe de visiteurs estimés ayant commencé à la même période, suivi sur des
intervalles suivants. NEXUS-01 ne stocke ni n’observe aucune personne : la
méthode s’applique à des tableaux déjà agrégés fournis par l’utilisateur.

## Définir la lecture

- Événement de départ : première visite, première action clé ou achat.
- Fenêtre : jours ou semaines après le départ. Fixe-la avant de comparer.
- Groupe : période d’entrée, canal, version de page ou segment déclaré.
- Retour : nouvelle action pertinente, pas simple rechargement automatique.
- Taille de chaque cohorte : indispensable pour juger la stabilité.

## Prudence

Avec moins de quelques dizaines de visiteurs par cohorte, un écart peut être
dû au hasard. Les dernières cohortes sont incomplètes : ne compare pas une
cohorte récente observée trois jours avec une ancienne observée trente jours.
Un changement de définition de visiteur, de filtre ou de date peut créer une
fausse tendance. La rétention d’un service n’est pas la même que celle d’un
site de contenu : précise le succès attendu.

## Limites de vie privée

La pseudonymisation par sel rotatif rend l’estimation approximative. Les
navigateurs qui bloquent la mesure ou effacent leurs données réduisent les
volumes. Aucun suivi individuel n’est reconstitué, aucune liste de personnes
n’est demandée et aucune donnée sensible n’est exploitée.

## Livrable

Rends un tableau : cohorte, effectif de départ, fenêtre, retour observé,
complétude, tendance et commentaire. Ajoute les définitions, les effectifs
manquants et trois actions à tester, classées par preuve disponible. Indique
clairement que toute causalité reste une hypothèse.
