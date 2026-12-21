---
name: affine-plan
description: Établir un plan de travail documentaire, de wiki, de tableau blanc léger, de tableau Markdown ou de présentation, avec validation avant écriture.
---
# Commande /affine-plan

Demande à traiter : {{prompt}}

## Démarche

1. Lire avec `skill_read` les compétences `affine-plan-tableau-blanc`,
   `affine-structuration-wiki` et `affine-modeles-documents`.
2. Reformuler le besoin en une phrase : décider, expliquer, organiser ou
   présenter.
3. Choisir le format le plus léger qui répond au besoin :
   - document ou page wiki pour expliquer et relier ;
   - one-pager ou plan de projet pour décider ;
   - tableau Markdown pour comparer ou suivre ;
   - kanban Markdown pour répartir des tâches ;
   - carte mentale Mermaid ou description SVG pour un tableau blanc ;
   - plan de présentation pour une audience.
4. Produire le plan : objectif, public, sections ou nœuds, liens, sources à
   vérifier, actions et risques. Pour une carte mentale, fournir un bloc
   `mermaid` ; pour un tableau, définir les colonnes avant les lignes.
5. Signaler les limites : un plan Mermaid ou Markdown n’est pas un canevas
   interactif ; aucun nouvel onglet n’est créé.
6. Demander confirmation avant d’écrire dans un document, le cerveau Obsidian
   ou le dossier autorisé. Ne pas inventer de fait ni de source.
7. Ne pas ajouter d’outil, de script ou d’appel réseau.

## Format attendu

- Besoin reformulé et format choisi.
- Plan ou diagramme proposé.
- Points à vérifier et prochaines actions.
- Mention explicite : « aucun fichier modifié » ou confirmation demandée.
