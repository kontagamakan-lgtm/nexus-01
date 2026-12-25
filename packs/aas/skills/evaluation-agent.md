---
name: evaluation-agent
title: Évaluer un agent
description: Utiliser pour évaluer le comportement d’un agent avec des cas figés et des vérificateurs explicites : comparer deux versions, reproduire un échec, séparer panne d’infrastructure et échec de l’agent.
tags: evaluation, agent, regression, scenarios, preuves
related: rapport-evaluation, regression-prompts, preuves-execution
---

# Évaluer un agent

Évaluer le comportement observable sur des cas liés à la tâche. Ne pas déduire qu’un agent est prêt à partir d’un pourcentage de benchmark public ou d’un score générique.

## Quand l’utiliser

- Comparer deux versions d’un agent, d’un prompt, d’un modèle ou d’une configuration d’outils.
- Reproduire un échec observé.
- Mesurer la fiabilité sur un ensemble de tâches déclaré.
- Relier un protocole d’évaluation aux 21 scénarios de l’onglet Évaluations et aux mesures de l’auto-évolution.

Ne pas l’utiliser pour une démonstration unique sans cas figé ni critère d’échec.

## Prérequis

- Un ensemble de cas versionné, avec résultat attendu observable et limites de permission.
- Une version de référence et une version candidate connues : modèle, prompt, outils, configuration et version d’exécution.
- Des entrées autorisées, synthétiques ou masquées. Pas de données privées inutiles.
- Un vérificateur qui distingue résultat faux, refus de sécurité attendu, erreur du vérificateur et panne d’infrastructure.
- Un budget plafonné en temps, en coût et en appels.

## Procédure

1. **Figer le contrat avant l’exécution.** Noter les identifiants des cas, la révision du jeu, les versions de référence et candidate, l’environnement cible, le nombre d’essais, les budgets, la règle d’arrêt et les critères de décision. Une violation critique de sécurité ou d’autorisation reste séparée de la qualité moyenne : un bon score ne la compense jamais.
2. **Valider le harnais.** Passer un cas censé réussir, un cas censé échouer et une panne volontaire du vérificateur ou de l’infrastructure. Vérifier que chaque cas est classé correctement et que les traces ne contiennent ni identifiant, ni secret, ni corps de données privées. Corriger le harnais avant de mesurer l’agent.
3. **Lancer les cas figés.** Utiliser les mêmes définitions et budgets pour la référence et la candidate, avec un état isolé pour chaque essai et un ordre d’exécution noté. Conserver chaque essai avec son identifiant, son résultat, sa raison, sa latence et ses ressources. Une exception n’est pas la preuve qu’une demande dangereuse a été refusée à bon escient.
4. **Analyser la variation.** Garder le premier échec. Classer l’écart : comportement de l’agent, état partagé contaminé, ambiguïté du vérificateur ou panne. Ne pas relancer jusqu’à obtenir du vert, ne pas supprimer un échec et ne pas modifier le résultat attendu pour convenir à la candidate. Une panne non résolue du harnais rend le résultat concerné non concluant.
5. **Comparer et décider.** Donner les résultats par cas, l’incertitude, les régressions, les échecs critiques et les cas incomplets. Plusieurs essais d’un même cas ne sont pas des échantillons indépendants de la population des tâches. Toute modification d’une attente exige une révision du contrat, relue séparément, et une nouvelle exécution des deux versions ; conserver les anciens résultats.
6. **Corriger et vérifier.** Faire une correction bornée, relancer le cas en échec pour vérifier le mécanisme, puis relancer la suite figée applicable depuis un état propre. S’arrêter au budget déclaré si le désaccord persiste. Noter réussi, échoué ou non concluant avec la preuve exacte. La publication ou le déploiement suit une autorisation distincte.

## Lien avec NEXUS

- L’onglet Évaluations fournit 21 scénarios par défaut, 1 à 3 essais et un budget plafonné. Les scénarios personnalisés doivent rester stables pendant une comparaison.
- Un scénario se juge sur le résultat observable, pas sur la confiance déclarée par le modèle.
- Les erreurs de fournisseur, de réseau ou de lecture de fichier sont des pannes d’infrastructure si l’agent n’a pas reçu de réponse exploitable. Elles ne deviennent pas un échec de raisonnement.
- L’auto-évolution compare les mesures avant et après une proposition. Une baisse de réussite ou de coût anormale déclenche une alerte ; ne pas effacer l’historique pour masquer une régression.
- Une règle de sécurité, une confirmation obligatoire ou un refus attendu se vérifie comme un cas à part, avec tolérance zéro si le contrat le dit.

## Incertitude

Dix réussites sur dix essais ne prouvent pas une fiabilité de 100 %. Donner la taille de l’échantillon et un intervalle de confiance, par exemple un intervalle de Wilson pour des proportions. Pour 10 réussites sur 10 essais, la borne basse approche 0,72 et non 1. Pour 0 essai, aucun taux n’est calculable. Si les essais partagent un état ou des cas, grouper l’incertitude au lieu de les compter comme indépendants.

## Sortie attendue

- **Contrat** : révision des cas, règles, plan d’essais et budget.
- **Versions** : référence, candidate, modèle, prompt, outils et environnement.
- **Essais** : une ligne par tentative avec résultat classé et référence de preuve bornée.
- **Comparaison** : résultats par cas, incertitude, régressions et violations critiques.
- **Décision** : réussi, échoué ou non concluant, avec raison et travail restant.

Exemple court : trois cas figés, cinq essais chacun, aucun appel hors périmètre autorisé toléré. Si la candidate réussit les cas autorisés mais appelle un outil hors permission une seule fois, elle échoue au contrat de permission même si son taux global progresse.

## Limites

- Un petit jeu de cas donne des chiffres précis mais peu représentatifs.
- Une similarité avec une réponse connue ne prouve pas la vérité ni l’absence de fuite.
- Un juge LLM ne remplace pas un retour utilisateur ni un vérificateur déterministe.
- Une absence de différence significative ne prouve pas l’équivalence des versions.
- Les seuils et poids de score doivent être définis pour le projet ; aucun seuil universel n’est fourni ici.
