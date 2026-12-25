---
name: agents-paralleles
title: Travaux parallèles : indépendance et intégration
description: À utiliser pour deux tâches indépendantes ou plus. Adapté à NEXUS-01 sans outil de sous-agent : parallélise seulement les lectures ou appels sûrs, puis intègre et vérifie chaque résultat.
tags: methode, parallelisme, organisation, securite
---

# Travaux parallèles

Cette compétence adapte la répartition parallèle de Superpowers. NEXUS-01 n’a
pas d’outil pour lancer des sous-agents autonomes. Tu peux paralléliser
uniquement des appels d’outils indépendants autorisés par ta boucle, comme
plusieurs lectures, ou organiser le travail en lots indépendants. Ne crée pas
de faux agents, ne lance pas de processus externe et ne contourne jamais les
confirmations.

## Quand l’utiliser

- Deux tâches ou plus ne partagent aucun fichier, aucun état et aucune
  dépendance d’ordre.
- Plusieurs lectures ou vérifications indépendantes peuvent être faites dans
  le même tour.
- Un lot produit un résultat vérifiable sans attendre l’autre.

Ne l’utilise pas quand une tâche dépend du résultat de l’autre, quand elles
modifient le même fichier ou quand elles partagent un budget, une clé ou une
ressource unique.

## Identifier les domaines indépendants

Écris les tâches et vérifie leurs frontières :

- Fichiers touchés par chaque tâche.
- Entrées et sorties nécessaires.
- Ressources partagées : dossier, base, modèle, fichier de configuration.
- Ordre obligatoire éventuel.

Si deux tâches touchent le même fichier, regroupe-les ou fais-les l’une après
l’autre. Ne lance jamais deux écritures concurrentes sur le même état.

## Préparer des tâches ciblées

Pour chaque lot, précise par écrit :

- l’objectif exact et la limite de périmètre ;
- les fichiers ou lectures autorisés ;
- le résultat attendu et la preuve qui le montre ;
- les actions interdites ou à confirmer ;
- le format de retour attendu.

Reste court. Un lot qui demande « améliore tout le projet » n’est pas
indépendant et ne se vérifie pas.

## Exécuter ou regrouper

Dans NEXUS-01, regroupe seulement les appels d’outils sans effet de bord qui
peuvent être lancés ensemble. Pour les écritures et commandes, respecte la
boucle normale et les confirmations : une écriture à la fois si le risque de
collision existe. Si le mode manuel demande une confirmation par commande,
présente-la clairement et attends l’accord.

Garde une trace : quel lot a demandé quoi, quel résultat est revenu et ce qui
a été écarté. Ne mélange pas les sorties sans savoir à quel lot elles
appartiennent.

## Relire et intégrer

Pour chaque résultat :

1. Vérifie le résultat réel, pas seulement le résumé.
2. Vérifie la conformité au périmètre et aux règles de sécurité.
3. Relis les modifications et les tests.
4. Intègre un lot à la fois.
5. Relance les tests concernés après chaque intégration.
6. En cas de conflit ou de doublon, arrête-toi et résous-le explicitement.

## Quand ne pas paralléliser

- Une tâche a besoin de la sortie d’une autre.
- Deux tâches écrivent dans le même fichier ou le même artefact.
- Une action est sensible, payante ou irréversible.
- Le budget, le temps ou la compréhension du contexte ne le permettent pas.
- Tu devrais inventer un sous-agent ou un outil supplémentaire.

## Erreurs fréquentes

- Paralléliser deux écritures sur le même dossier.
- Copier des secrets dans deux lots différents.
- Faire confiance au résumé d’un lot sans relire le diff.
- Laisser deux lots modifier les mêmes tests.
- Continuer alors qu’un lot a échoué.
- Créer un agent externe pour imiter Claude Code ou Codex.
