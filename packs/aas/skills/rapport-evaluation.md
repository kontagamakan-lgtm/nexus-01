---
name: rapport-evaluation
title: Rapporter une évaluation d’agent
description: Utiliser pour rédiger un rapport d’évaluation qui garde distincts et comparables les résultats autonome, assisté, échoué, expiré et invalide, avec dénominateurs, incertitude et portes de décision explicites.
tags: evaluation, rapport, metriques, fiabilite
related: evaluation-agent, regression-prompts
---

# Rapporter une évaluation d’agent

Transformer des exécutions brutes en rapport utile à la décision, sans cacher les échecs ni surestimer les capacités. Rendre explicites les populations, les dénominateurs, les conditions d’expérience et les limites pour que chaque chiffre annoncé soit reproductible.

## Quand l’utiliser

- Rapporter une évaluation, une régression, un pilote ou des exécutions de production d’un agent.
- Comparer deux agents, prompts, harnais ou versions.
- Présenter un rapport lié au harnais d’évaluation NEXUS ou à la boucle vaccin.

## Étape 1 : figer le contrat de comparaison

Noter le jeu de tâches et l’échantillonnage, le modèle et le fournisseur, la version du prompt ou de la politique, les outils et le harnais, la grille du juge, le délai et les reprises, le budget de jetons ou de coût, l’environnement et la politique d’intervention humaine. Donner à cette configuration une étiquette ou une empreinte stable.

Si une condition matérielle diffère entre deux exécutions, marquer la comparaison comme **non équivalente**. Donner au mieux une observation directionnelle, sans affirmer que le changement de l’agent a causé l’écart.

## Étape 2 : construire un registre de résultats exclusifs

Classer chaque tentative prévue exactement une fois :

- **Succès autonome** : l’agent satisfait le vérificateur sans intervention humaine.
- **Succès assisté** : la tâche réussit seulement après une intervention humaine.
- **Échec** : l’exécution atteint un échec terminal évaluable.
- **Expiration** : l’exécution épuise le budget de temps ou d’étapes déclaré.
- **Invalide** : l’agent n’a jamais reçu d’évaluation valide à cause du harnais, de l’environnement ou de l’entrée.

Conserver pour chaque tentative : identifiant, tâche ou graine, index de reprise, tentative parente, étiquette de configuration, résultat, nombre d’interventions, durée, coût, preuve du vérificateur et raison d’invalidité. Ne jamais supprimer silencieusement une exécution invalide ou relancée.

Construire aussi un cumul par tâche unique. Pour chaque tâche, garder le résultat de la première tentative, puis le résultat final après application de la politique de reprise déclarée. Une tentative compte une fois dans les métriques par tentative ; une tâche compte une seule fois dans les métriques par tâche. Si la filiation des reprises ou la politique manque, ne pas annoncer de taux de réussite final par tâche.

## Étape 3 : attacher chaque taux à son dénominateur

Appeler `N_all` toutes les tentatives, reprises comprises, et `N_eval = N_all - N_invalid` les tentatives évaluables. Appeler `T_all` les tâches uniques prévues et `T_eval` les tâches ayant un résultat valide après la politique de reprise.

Formules :

- succès autonome par tentative = `N_autonome / N_eval` ;
- succès assisté par tentative = `N_assiste / N_eval` ;
- non-complétion par tentative = `(N_echec + N_expiration) / N_eval` ;
- taux de tentatives invalides = `N_invalide / N_all` ;
- complétion à la première tentative = `T_premiere_reussie / T_all` ;
- complétion finale par tâche = `T_reussies_finales / T_eval` ;
- livraison opérationnelle par tâche = `T_reussies_finales / T_all`.

Toujours donner les effectifs à côté des taux. Nommer clairement l’unité : un taux par tentative n’est pas une complétion de flux de travail. Donner aussi le taux de reprise et le nombre de tentatives par tâche. Vérifier que les catégories évaluables totalisent `N_eval`, que toutes les catégories totalisent `N_all` et que le cumul des tâches totalise `T_all`.

Si `N_eval` vaut zéro, écrire « indisponible » pour les taux par tentative et « non concluant » pour toute porte qui en dépend. Appliquer la même règle à tout dénominateur nul.

## Étape 4 : garder les populations de latence et de coût honnêtes

Séparer la latence d’un succès autonome, la latence de bout en bout d’un succès assisté et le temps jusqu’à l’échec terminal. Un P50 calculé sur les seuls succès n’est pas le P50 global. On ne moyenne pas et on ne pondère pas des médianes de sous-groupes pour reconstruire une médiane globale.

Calculer un centile global seulement à partir d’observations individuelles et dire comment les expirations sont traitées. Si les durées sont censurées à droite, donner la politique de censure ou utiliser une estimation adaptée. Appliquer les mêmes étiquettes de population aux jetons et aux coûts.

## Étape 5 : quantifier l’incertitude et la comparabilité

Pour une évaluation aléatoire, donner la taille d’échantillon et un intervalle ou une distribution de plusieurs exécutions à côté des taux principaux. Pour une comparaison, donner l’écart absolu et vérifier que les deux côtés partagent le contrat figé de l’étape 1. Si des données manquent, si les conditions diffèrent ou si les intervalles sont trop larges, écrire « non concluant » au lieu de désigner un gagnant.

## Étape 6 : appliquer les portes de décision déclarées

Définir les portes avant de lire le résultat : réussite autonome minimale, taux d’expiration maximal, zéro violation critique de sécurité, borne de latence ou de coût. Rendre pour chaque porte : réussite, échec ou non concluant.

Ne pas déduire la disponibilité en production d’un seul taux de réussite. Sans seuils ni exigences de risque fournis, écrire que la disponibilité n’est pas déterminée et lister les portes manquantes.

## Exemple illustratif

120 tâches uniques, une tentative chacune, dont 12 exécutions invalides pour cause d’infrastructure, 48 succès autonomes, 24 succès assistés, 20 échecs et 16 expirations :

- Tentatives évaluables : 108 sur 120.
- Succès autonome : 48 sur 108, soit 44,4 %.
- Succès assisté : 24 sur 108, soit 22,2 %.
- Non-complétion : 36 sur 108, soit 33,3 %.
- Complétion à la première tentative : 72 sur 120, soit 60,0 %.
- Complétion finale par tâche : 72 sur 108, soit 66,7 % sans reprise.
- Livraison opérationnelle : 72 sur 120, soit 60,0 %.
- Invalides : 12 sur 120, soit 10,0 %.
- Latence globale P50 : indisponible à partir des agrégats par sous-groupe.
- Disponibilité : non concluante tant que les portes ne sont pas déclarées.

## Bonnes pratiques

- Donner effectifs, formules, dénominateurs et exclusions ensemble.
- Séparer capacité autonome et réussite assistée.
- Garder les taux d’expiration et d’exécutions invalides même quand on publie un score sur les seules exécutions valides.
- Associer chaque métrique globale à des catégories d’échec et à des preuves représentatives.
- Relancer les deux versions sous un même contrat figé avant d’affirmer une amélioration causale.
- Masquer identifiants, prompts privés, données personnelles et sorties sensibles tout en gardant des références de preuve stables.
- Traiter les violations critiques de sécurité comme des portes séparées, pas comme une moyenne de qualité.

## Erreurs fréquentes

- Présenter un succès assisté comme un succès autonome.
- Laisser disparaître les expirations ou les exécutions invalides du dénominateur.
- Présenter un P50 plus rapide calculé sur les seuls succès comme la vitesse du système.
- Choisir le verdict de livraison après avoir vu les résultats.
- Donner un taux sans indiquer s’il porte sur des tentatives ou des tâches.

## Limites

- Cette méthode structure et interprète les preuves fournies ; elle ne valide pas le vérificateur et ne recrée pas les exécutions manquantes.
- Un petit jeu de tâches biaisé peut produire des chiffres précis mais non représentatifs.
- Une signification statistique n’établit ni la sécurité en production, ni la valeur pour l’utilisateur, ni un coût acceptable.
- La disponibilité reste non concluante sans seuils d’acceptation, politique de gravité et preuves requises.
