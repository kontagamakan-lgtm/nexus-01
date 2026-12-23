---
name: isolation-branche
title: Isolation de branche : protéger le travail en cours
description: À utiliser avant un travail qui doit être isolé du dossier courant. Vérifie le dépôt, propose une branche ou un worktree, demande l’accord humain et établit une base de tests propre.
tags: methode, git, isolation, securite
---

# Isolation de branche

Cette compétence adapte la méthode des worktrees Git de Superpowers aux règles
de NEXUS-01. Elle protège le travail en cours avant une modification
importante. Elle ne crée rien automatiquement : toute commande passe par
`shell_run` avec confirmation quand le mode manuel l’exige.

## Quand l’utiliser

- Avant d’exécuter un plan qui modifie plusieurs fichiers.
- Quand le dépôt est sur une branche principale et que la personne n’a pas
  demandé de travailler directement dessus.
- Quand deux travaux doivent rester séparés.
- Quand une base de tests propre est nécessaire pour comparer avant et après.

## Étape 0 : regarder l’existant

Avec `shell_run`, en lecture seule et avec confirmation si nécessaire :

- Affiche la racine du dépôt et la branche courante.
- Affiche l’état des fichiers modifiés et non suivis.
- Vérifie si le dossier est déjà un worktree ou un sous-module.
- Vérifie si un worktree existe déjà pour ce sujet.

Ne lance jamais `git reset`, `git clean`, `git checkout --` ni une suppression
de dossier pour « repartir propre ». Signale les modifications existantes et
laisse la personne décider.

## Étape 1 : proposer le choix

Si la personne n’a pas déjà choisi, propose deux options simples :

1. Une branche locale dans le dépôt courant, via `git switch -c nom-court`.
2. Un worktree séparé, via `git worktree add chemin nom-court`.

Explique en une phrase la différence : le worktree garde le dossier courant
intact mais utilise un autre dossier et un peu plus d’espace disque. Recommande
le worktree pour un plan long ou risqué, la branche simple pour une petite
modification. Attends l’accord explicite avant de créer la branche ou le
worktree.

Si Git n’est pas disponible ou si le dossier n’est pas un dépôt, dis-le. Tu
peux proposer une copie de travail séparée dans le dossier autorisé, mais
seulement avec l’accord de la personne.

## Étape 2 : préparer l’espace

Dans le nouvel espace :

- Installe uniquement les dépendances déjà prévues par le projet, sans
  téléchargement ni script inconnu.
- Ne copie aucun secret, jeton ou fichier de configuration personnel dans le
  nouveau dossier.
- Vérifie que les fichiers du projet sont bien présents et que le dossier
  autorisé couvre le nouvel espace. Sinon demande l’accord et la mise à jour
  nécessaire, sans contourner le contrat de périmètre.

## Étape 3 : base de tests propre

Lance la commande de vérification prévue par le plan ou le dépôt. Note le
résultat réel. Si les tests échouent déjà avant tes changements, arrête-toi et
montre la sortie. Ne commence pas un plan sur une base rouge sans accord
explicite. Si la base est verte, garde une trace courte du résultat.

## Étape 4 : rendre compte

Indique en quelques lignes le chemin ou la branche, la base de tests, les
fichiers déjà modifiés avant ton arrivée et les limites rencontrées. Rappelle
que tu ne pousses rien et que tu ne supprimeras l’espace de travail qu’après
la procédure `fin-branche` et un accord humain.

## Erreurs fréquentes

- Créer une branche ou un worktree sans accord.
- Supprimer des fichiers non suivis qui ne t’appartiennent pas.
- Lancer la vérification de base après avoir déjà modifié du code.
- Utiliser un script shell inconnu ou un dossier hors du périmètre autorisé.
- Pousser la nouvelle branche pour « sauvegarder » sans demande.
- Continuer alors que la base de tests est déjà rouge.
