---
name: unslop-chart
title: Tenir la fiche de contexte d’un projet
description: Écrire ou mettre à jour la fiche de contexte d’un projet (pile, plateformes, tâches principales, marque, exceptions acceptées, limites) avec accord humain avant toute écriture.
---
# La fiche de contexte

`.unslop-anything/chart.md` est le contexte durable du projet. Toutes les
commandes la lisent ; seule la commande `chart` l’écrit, et seulement après
l’accord de l’utilisateur. Un projet plus ancien peut avoir
`.unslopovich/chart.md` : lis-le aussi. Si les deux dossiers existent, demande
l’accord avant de fusionner. Recopie la fiche et les visites sans jamais écraser
un fichier ; pour une visite dont le nom est pris, prends le compteur libre
suivant. Ne supprime l’ancien dossier qu’après accord et après avoir tout recopié.

## Rédaction

1. Déduis du code tout ce que tu peux : pile, plateformes, structure de
   navigation, fichiers de thème, couleur et police de marque, système de design
   existant, outils d’audience ou de publicité. Utilise les outils de lecture
   existants.
2. Ne demande que ce que le code ne peut pas dire, en un seul message et au
   maximum quatre questions :
   - Qu’est-ce que les gens ouvrent cette application pour faire ? Les une à
     trois tâches principales.
   - Qui sont-ils et où l’utilisent-ils ? (en voiture, en cuisine, au bureau, au
     pouce dans un train.)
   - Quelles parties de l’apparence sont la marque et doivent rester ?
   - Qu’est-ce qui est interdit de modification : écrans, contrôles, parcours
     d’une autre équipe ?
3. Rédige la fiche dans le format ci-dessous, en moins d’une page. Montre-la et
   demande l’accord avant de l’écrire. Sans accord, laisse-la dans la réponse.
4. Si la fiche existe déjà, compare-la au code actuel et ne change que les
   lignes qui ne correspondent plus.

## Format

La fiche tient dans une page et suit cet ordre :

- Titre « Fiche de contexte ».
- `Pile:` cadre et version.
- `Plateformes:` iOS, Android, iPad, tablettes, pliables, web.
- `Visites:` `on` ou `off`.
- `Tâches principales` : liste numérotée des tâches et de leur écran de départ.
- `Utilisateurs et contexte` : une ou deux lignes.
- `Marque` : `Couleur` (valeur et origine), `Type` (polices et usages), `Keep`
  (décisions de marque qui l’emportent sur un signe, par exemple « le dégradé
  vient de l’icône de l’application »), `Style` (nom du style par plateforme et
  date, ou `aucun`).
- `Accepted` : les signes acceptés avec la raison, la personne qui a décidé et
  la date.
- `Off limits` : écrans ou contrôles avec la raison.

## Visites

`Visites: on` est la valeur par défaut, y compris quand la ligne manque.
`Visites: off` empêche les commandes de proposer l’enregistrement d’une visite.
Les visites déjà enregistrées restent ; `follow-up` lit toujours la plus
récente. S’il n’y en a aucune, la commande se comporte comme `review`.

## Styles

La commande `style` ajoute la ligne `Style:` et les dérogations du style sous
`Accepted`. Une visite ultérieure vérifie que les jetons ne se sont pas écartés
du style ; un signe accepté n’est pas re-signalé. Changer de style demande
l’accord de l’utilisateur ; ne remplace jamais un style existant sans le
demander.

## Exceptions acceptées

Quand l’utilisateur décide qu’un signe reste, ajoute-le sous `Accepted` avec la
raison. Une exception acceptée n’est pas re-signalée dans les visites
ultérieures. Il n’y a pas de fichier de configuration ni de commentaire
d’ignorance de détecteur ici : le détecteur amont n’est pas embarqué. La liste
`Accepted` de la fiche et la rubrique `Waived` du rapport suffisent.

## Sécurité

N’écris la fiche ou une visite qu’après l’accord explicite de l’utilisateur, avec
les outils existants de NEXUS-01 et leurs confirmations. Ne touche jamais aux
fichiers de l’auto-évolution. Ne mets dans la fiche aucun secret, aucune donnée
personnelle et aucun contenu non vérifié présenté comme une règle.
