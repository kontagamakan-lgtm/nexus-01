---
name: lecons-session
title: Transformer une session en leçon
description: Utiliser après un incident résolu ou une correction répétée pour en faire une procédure courte, sourcée et vérifiable. Produit un brouillon proposé, jamais une écriture automatique en mémoire.
tags: lecon, incident, procedure, vaccin, auto-evolution
related: redaction-competences, preuves-execution
---

# Transformer une session en leçon

Capturer une seule leçon réutilisable dont le déclencheur, la correction et la vérification s’expliquent sans conserver une conversation privée. La sortie est une procédure relue, pas une mise à jour automatique de la mémoire.

## Quand l’utiliser

- Après un échec résolu.
- Après une correction spécifique au projet répétée plusieurs fois.
- Sur demande explicite de garder ce qui a été appris.

Ne pas l’utiliser pour une faute de frappe unique, une hypothèse non résolue, une panne passagère du fournisseur ou une leçon déjà couverte par la documentation du projet. Une session longue ne suffit pas à rendre une leçon réutilisable.

## Prérequis

- Un résumé de session autorisé ou les traces utiles, les fichiers touchés et l’observation qui confirme la correction.
- La portée de la leçon : ce projet, cette version d’outil ou une procédure plus générale.
- Une destination autorisée si l’utilisateur demande l’enregistrement. Sinon, rendre seulement un brouillon dans la réponse.
- Ne jamais modifier la mémoire utilisateur, les compétences ou la configuration de l’agent sans demande explicite.

## Procédure

1. **Séparer hypothèses et cause observée.** Identifier la fausse hypothèse de départ et le comportement final réellement observé. Garder les pistes non vérifiées hors de la cause.
2. **Relire la source et le résultat du contrôle.** Une correction dont on se souvient mais qui n’a jamais été exercée reste une hypothèse ouverte. Vérifier le fichier, la trace ou le test actuel.
3. **Donner un déclencheur étroit.** Écrire les prérequis, y compris la version d’outil ou d’exécution quand la correction en dépend. Un déclencheur trop large transforme un correctif local en règle universelle fausse.
4. **Décrire la plus petite procédure utile.** Donner la reproduction du diagnostic, la correction et la vérification avec le résultat attendu. Ajouter un contre-exemple où la procédure ne s’applique pas.
5. **Retirer les données sensibles.** Supprimer identifiants, noms d’utilisateurs, chemins personnels absolus, messages privés et détails sans rapport. Préférer un exemple synthétique minimal à la copie d’une conversation.
6. **Comparer aux consignes existantes.** Si une note de projet ou une compétence couvre déjà le sujet, proposer une modification ciblée au lieu de créer un doublon. Conserver la provenance : observation d’origine, puis généralisation éventuelle.
7. **Présenter le brouillon et ses preuves.** N’enregistrer que dans le cadre déjà autorisé par l’utilisateur, puis relire le résultat enregistré. Pour une leçon issue d’un incident, le brouillon peut alimenter la boucle vaccin ou une proposition d’auto-évolution ; il reste soumis à validation humaine.

## Format du brouillon

- **Titre** : court et concret.
- **Déclencheur** : situation où appliquer la leçon.
- **Prérequis** : fichiers, version, droits ou état nécessaires.
- **Procédure** : étapes numérotées, sans script ni commande non vérifiée.
- **Vérification** : contrôle à lancer ou à observer, résultat attendu.
- **Contre-exemple** : cas où la leçon ne s’applique pas.
- **Preuves** : trace, test, extrait ou observation qui soutient la leçon.
- **Portée** : projet, version d’outil ou règle générale, avec la date.
- **Statut** : brouillon proposé, non écrit en mémoire.

## Exemple illustratif

Un test d’interface affichait un ancien message de réussite pendant qu’une validation asynchrone était encore en cours. La correction associe chaque résultat au contenu exact qui l’a déclenché, affiche un état d’attente et ignore les réponses des requêtes dépassées.

Leçon : déclencheur « un résultat asynchrone peut survivre au contenu qu’il décrit » ; prérequis « le composant garde le contenu et un résultat asynchrone » ; procédure « lier le résultat à son contenu, afficher l’attente tant que la liaison ne correspond pas, ignorer les requêtes dépassées » ; vérification « modifier une saisie valide vers une saisie invalide pendant la validation, aucun ancien succès ne doit rester affiché » ; limite « ne prouve pas la justesse sémantique de la validation ».

## Limites

- Les transcripts varient selon les outils. Un format inconnu exige un adaptateur ; zéro message ne prouve pas qu’aucun travail utile n’a eu lieu.
- Une leçon vérifiée n’est ni relue sémantiquement ni autorisée à être enregistrée pour autant.
- Recontrôler les leçons liées à une version avant de les réutiliser. Ne pas promouvoir un contournement local en règle universelle sans preuve supplémentaire.
- Le brouillon n’est jamais une écriture silencieuse dans la mémoire, Obsidian ou une compétence.
