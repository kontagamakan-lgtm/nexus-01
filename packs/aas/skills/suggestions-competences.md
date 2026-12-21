---
name: suggestions-competences
title: Suggérer des compétences candidates
description: Utiliser pour analyser un historique autorisé NEXUS et repérer les demandes répétées trois fois ou plus, puis proposer des compétences ou commandes candidates avec preuves. Lecture seule et proposition uniquement.
tags: competence, historique, suggestion, traces, lecture-seule
related: redaction-competences, lecons-session
---

# Suggérer des compétences candidates

Lire un historique autorisé pour repérer les demandes répétées et les besoins non couverts, puis proposer des compétences ou commandes candidates. La méthode est en lecture seule : elle ne crée, ne modifie et n’installe rien.

## Quand l’utiliser

- Quand l’utilisateur veut repérer des flux de travail répétés dans ses traces ou exports NEXUS.
- Avant de créer une nouvelle compétence, pour vérifier qu’un besoin revient vraiment.
- Pour proposer une commande qui évite de répéter les mêmes instructions.

Ne pas l’utiliser pour parcourir un historique hors du dossier autorisé ou pour lire des secrets. Ne pas présenter une suggestion comme une création automatique.

## Sources autorisées

Utiliser seulement ce que l’utilisateur met à disposition : traces d’exécution, exports de tâches ou de chat, historique des tâches planifiées, journal des propositions ou un dossier explicitement autorisé. Remplacer les anciens chemins d’un autre outil par ces sources NEXUS. Si une source n’est pas accessible, le dire et utiliser seulement les sources disponibles.

Ne pas inventer de nombre d’appels d’outils ni de temps gagné quand l’historique ne contient que les prompts. Marquer ces valeurs « indisponible » ou « estimation ».

## Méthode d’analyse

1. **Délimiter la fenêtre.** Noter la période et les sources analysées. Ne lire que cette fenêtre.
2. **Extraire les demandes.** Relever les messages utilisateur, titres de tâches et prompts réellement présents. Masquer les secrets et données personnelles dès la lecture.
3. **Regrouper par intention.** Regrouper les formulations proches qui demandent le même résultat. Deux formulations différentes du même besoin comptent dans le même groupe.
4. **Compter.** Ne retenir un groupe que s’il apparaît **au moins trois fois**. Une demande isolée n’est pas une compétence.
5. **Mesurer la complexité utile.** Si les traces contiennent les appels d’outils, compter les appels par occurrence et leur moyenne. Sinon écrire « indisponible ». Repérer aussi les séquences multi-étapes, les demandes sans méthode dédiée et les contournements répétés.
6. **Préparer les preuves.** Pour chaque candidat, garder des extraits courts et masqués, avec la source et un identifiant ou une date. Résumer les demandes sensibles sans les recopier.
7. **Classer.** Proposer une priorité haute, moyenne ou basse. Proposer le format : compétence, commande, ou « ne pas créer » si le besoin est rare, trop vague ou déjà couvert par une compétence installée.

## Format de sortie

Pour chaque candidat retenu :

- **Nom proposé** : court, en minuscules avec tirets.
- **Motif** : ce que l’utilisateur répète.
- **Fréquence** : nombre d’occurrences dans la fenêtre analysée.
- **Complexité** : appels d’outils par occurrence, ou indisponible.
- **Économie estimée** : estimation clairement étiquetée, ou indisponible.
- **Preuves** : deux ou trois extraits masqués avec source.
- **Recommandation** : compétence, commande ou ne pas créer, avec raison.
- **Priorité** : haute, moyenne ou basse.

Si aucun groupe n’atteint trois occurrences, l’écrire et expliquer pourquoi. Ne pas remplir la liste avec des cas isolés.

## Suite

Après le rapport, demander si l’utilisateur veut créer l’un des candidats. La création passe par le parcours normal : rédaction avec `redaction-competences`, revue, puis clic humain. Ne jamais créer de compétence ni de commande sans accord.

## Limites

- L’historique peut contenir un contexte sensible. Résumer les motifs sans exposer d’extraits privés inutiles.
- Un historique incomplet sous-estime les répétitions. Le nombre observé vaut seulement pour la fenêtre et les sources analysées.
- Les suggestions sont des propositions et demandent une relecture humaine avant création ou publication.
- Les estimations de temps gagné ne sont pas des mesures.
- L’analyse ne remplace pas la revue des compétences existantes : vérifier qu’une méthode proche n’existe pas déjà avant de recommander une création.
