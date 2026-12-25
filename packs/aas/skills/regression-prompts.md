---
name: regression-prompts
title: Tester une régression de prompt
description: Utiliser pour comparer un changement de prompt, de modèle ou de juge sur un ensemble fixe. Consigne les réglages réels, les contrôles obligatoires, les résultats manquants et les limites du juge.
tags: prompt, regression, evaluation, juge, tests
related: evaluation-agent, rapport-evaluation
---

# Tester une régression de prompt

Comparer une version de référence et une version candidate sur un ensemble de cas figé. Le but est de détecter une baisse de schéma, de factualité, de refus, de choix d’outil ou d’achèvement, pas de produire un score flatteur.

## Quand l’utiliser

- Comparer un changement de prompt à une référence observée.
- Changer de modèle, de réglages d’inférence ou de juge.
- Décider si un prompt se conserve, se révise ou se rejette pour un ensemble de cas donné.

## Procédure

1. **Figer les cas.** Définir la tâche, des cas représentatifs et les résultats interdits. Utiliser des données synthétiques ou autorisées et masquées. Figer les identifiants et la révision du jeu avant l’exécution.
2. **Enregistrer les réglages réels.** Noter l’empreinte du prompt de référence et du prompt candidat, l’identifiant et la version exacts du modèle disponibles, les réglages d’inférence, les versions d’outils et l’environnement d’évaluation. Ne pas changer discrètement de modèle entre les deux passages et ne pas recopier des options d’anciennes familles de modèles.
3. **Déclarer les contrôles et les règles d’acceptation.** Utiliser des contrôles déterministes de schéma ou de champs pour les sorties structurées, des contrôles de comportement pour les outils et une grille claire pour le texte libre. Une similarité ne prouve ni la vérité factuelle ni la justesse d’un code.
4. **Exécuter des cas appariés.** Lancer référence et candidate avec les mêmes permissions, le même budget et des états indépendants. Noter latence, coût et essais répétés si la variabilité compte. Une expiration, une sortie absente ou une erreur de juge est un résultat incomplet, pas une réussite ni un coût nul.
5. **Traiter le juge comme une preuve limitée.** Masquer ou randomiser l’ordre de présentation quand c’est possible. Calibrer le juge sur des exemples étiquetés par des humains et noter son identité et sa grille. Ne pas lui demander de vérifier un raisonnement privé et ne pas prendre sa confiance pour une mesure objective de justesse.
6. **Relire les différences cas par cas.** Donner les dénominateurs, les échecs et l’incertitude. Garder visibles les échecs obligatoires de sécurité ou de schéma même si la similarité globale progresse. Appliquer la règle déclarée à l’avance, pas un seuil choisi après les résultats.
7. **Conserver un rapport masqué.** Enregistrer les artefacts exacts dans un emplacement autorisé. Décider conserver, réviser ou rejeter pour ce jeu de cas. Le déploiement est une décision séparée.

## Registre de régression

Champs utiles pour chaque cas :

- identifiant de cas, texte stable et unique ;
- révision du jeu de données : inventaire exact, contrôles attendus et étiquettes ;
- révision du prompt : empreinte de la référence et de la candidate ;
- version d’exécution du modèle et réglages ;
- contrôle attendu : champs JSON obligatoires ou critère de grille approuvé ;
- résultat : réussi, échoué ou incomplet ;
- preuve : sortie masquée, trace d’outil ou contrôle observé ;
- configuration du juge si utilisé : identifiant, grille, version et limites de calibration ;
- latence en millisecondes : nombre positif ou absent, jamais inventé ;
- coût : montant et devise, ou inconnu si non observé ;
- révision d’exécution qui relie le rapport aux essais réels.

Les identifiants et statuts doivent avoir la même représentation partout. Ne pas placer de prompts privés, messages utilisateur, secrets ou jetons dans un rapport partagé.

## Lecture du résultat

Un cas sur deux est observé, l’autre n’a aucune sortie : le rapport est **incomplet**, pas une victoire. Tous les cas observés sont réussis : le rapport dit **contrôles réussis** uniquement pour ceux qui ont été enregistrés. Ce n’est ni une validation de livraison ni un certificat général de qualité. Si un résultat est inattendu ou dupliqué, ou si un identifiant manque, classer le rapport comme incomplet et expliquer pourquoi.

## Limites

- La correspondance exacte de texte convient mal aux sorties ouvertes valides ; les plongements et les juges ont des angles morts.
- Un ensemble de référence doit être relu et versionné ; le nommer ne le crée pas.
- Aucun adaptateur fournisseur, juge, jeu de données ou suite exécutable n’est inclus ici. Utiliser les moyens du projet et dire ce qui a réellement été exécuté.
- Un ensemble fini ne prouve pas le comportement futur d’un prompt ni l’absence d’injection.
- Un changement de juge change la mesure : le noter et recalibrer avant de comparer.
