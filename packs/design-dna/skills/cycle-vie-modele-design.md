---
name: cycle-vie-modele-design
title: Cycle de vie d’un modèle de design
description: Conserver un modèle dans le temps : passeport, maturité, règle de rendu épinglée, migration explicite, stockage chiffré et concept de bundle portable .dnab.
tags: design, cycle-de-vie, passeport, migration
related: modele-scene-design, verification-fidelite-visuelle
---

# Cycle de vie d’un modèle de design

## But

Garder un modèle de design compréhensible et vérifiable dans le temps. Utilise les
notes Obsidian et les artefacts chiffrés existants de NEXUS-01. Ne crée ni stockage
nouveau, ni base de données, ni traitement de fichiers binaires.

## Passeport du modèle

Chaque modèle porte un passeport lisible :

- identifiant et version ;
- propriétaire ou auteur de la demande ;
- dates de création et de dernière révision ;
- canvas, sources et licences connues ;
- empreintes des fichiers de référence si disponibles ;
- preuves et limites connues ;
- règle de rendu épinglée ;
- niveau de maturité et statut d’archivage.

Le passeport accompagne toujours le modèle. Sans lui, un modèle est difficile à
reprendre et ses preuves deviennent ambiguës.

## Niveaux de maturité

Propose des niveaux simples, sans promotion automatique :

1. `brouillon` : structure initiale, preuves incomplètes.
2. `structuré` : canvas, nœuds, rôles, contraintes et provenance décrits.
3. `vérifié` : niveaux de preuve requis contrôlés avec statuts explicites.
4. `archivé` : version figée, remplacée ou retirée, conservée pour consultation.

Un passage de niveau exige une décision humaine et la liste des preuves manquantes.

## Rendu épinglé

Note le contexte de rendu attendu : moteur ou outil de rendu, version, polices
disponibles, profil de couleurs, règles de mise en page et paramètres utiles. Une
règle de rendu épinglée signifie que toute modification de ce contexte est consciente
et tracée. Si aucun moteur n’est intégré, écris `rendu non vérifié` et ne promets pas
un rendu identique. Changer de moteur ou de version est une migration, pas un détail.

## Migration explicite

Pour passer à une nouvelle version de modèle ou de rendu :

1. inventorier les éléments, dépendances et preuves actuels ;
2. sauvegarder la version précédente avant toute transformation ;
3. décrire le mapping entre ancienne et nouvelle structure ;
4. signaler les pertes, conversions incertaines et polices de remplacement ;
5. faire valider le plan par une personne ;
6. exécuter la migration seulement après accord, ou fournir le mode opératoire ;
7. vérifier les niveaux de preuve pertinents ;
8. conserver un retour arrière et un journal de migration.

Ne migre jamais en silence et n’écrase pas l’ancien modèle sans sauvegarde.

## Stockage chiffré

Range le modèle dans une note Obsidian ou un artefact chiffré NEXUS-01 selon le
choix de l’utilisateur. Le passeport Design DNA suit le même choix : artefact chiffré
existant ou note du cerveau Obsidian. Retire les secrets, jetons et données personnelles inutiles.
Vérifie que les ressources liées restent accessibles avec les droits prévus. Ne crée
aucun stockage supplémentaire.

## Concept de bundle portable `.dnab`

Dans le noyau NEXUS-01, le format `.dnab` reste un concept : aucun export binaire
intégré, aucun nouvel outil agent. Un adaptateur externe optionnel
(`tools/design-dna-engine/`, Python, hors Electron) peut créer, vérifier et extraire
un bundle `.dnab` seulement si une personne le lance. Ce bundle est une archive ZIP
non chiffrée avec manifeste et empreintes SHA-256. Il ne remplace pas le chiffrement
des artefacts NEXUS-01 et doit être vérifié avant tout usage.

## Archivage

Pour archiver : gèle la version, note le remplaçant éventuel, conserve les preuves et
la provenance, et marque clairement le statut. L’archive reste lisible et ne doit pas
être modifiée par une adaptation ultérieure.

## Limites

Aucun traitement binaire, aucune archive exécutable, aucune migration automatique.
La méthode s’appuie uniquement sur les notes, artefacts et outils existants.
