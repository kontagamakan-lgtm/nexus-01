---
name: preuves-execution
title: Auditer les preuves d’exécution
description: Utiliser pour auditer en lecture seule une déclaration de réussite à partir des traces, checkpoints, approbations et appels d’outils. Sépare preuve, déduction et preuve manquante, sans relancer d’action.
tags: audit, preuves, traces, checkpoints, conclusions
related: rapport-relai, evaluation-agent, contrats-reprise
---

# Auditer les preuves d’exécution

Transformer une déclaration « c’est terminé » en affirmations vérifiables une par une. Reconstruire ce qui s’est passé avec les enregistrements disponibles, comparer chaque affirmation au meilleur témoin et garder la preuve manquante distincte de l’échec.

Cet audit est en lecture seule. Ne pas relancer d’outil, approuver une action, reprendre une tâche, modifier une trace ou déployer un fichier sans autorisation séparée de l’utilisateur.

## Quand l’utiliser

- Auditer une tâche terminée ou interrompue avec ses traces et artefacts.
- Vérifier si une déclaration de réussite de l’agent est réellement soutenue.
- Contrôler les preuves d’un checkpoint, d’une approbation, d’un appel MCP, d’un essai ou d’une mémoire.
- Séparer une réussite autonome d’une réussite assistée par l’utilisateur.

Ne pas l’utiliser pour instrumenter une future exécution ni pour accomplir les actions manquantes. Évaluer seulement les preuves déjà présentes.

## Établir le contrat

Noter avant de juger :

- l’objectif déclaré et les critères de réussite finaux ;
- les identifiants de tâche, d’exécution filiale et de checkpoint ;
- les versions utiles : code, configuration, modèle, prompt, schéma d’outils, artefacts ;
- les acteurs et frontières de confiance : agent, outils, serveur MCP, approbateur humain, système de fichiers ;
- les budgets de reprise, de délai, de jetons, de coût et d’escalade ;
- l’inventaire des preuves fournies et les lacunes de collecte connues.

Ne pas renforcer les critères de réussite après coup et ne pas les affaiblir pour coller aux preuves disponibles.

## Construire le registre des affirmations

Découper la déclaration globale en prédicats atomiques. Donner à chaque ligne un identifiant stable.

Champs utiles : identifiant, prédicat falsifiable, témoin attendu, références de preuve, contre-preuves, couverture attendue et observée, verdict et lacune.

Exemples de prédicats :

- chaque étape requise a atteint sa condition finale ;
- chaque appel d’outil requis a une réponse associée ;
- les reprises n’ont pas dupliqué d’effet déjà validé ;
- un checkpoint a été écrit durablement, vérifié et réellement chargé pour reprendre ;
- les branches parallèles respectent la règle de jonction déclarée ;
- une lecture de mémoire cite une source versionnée ;
- les budgets de reprise, de délai, de jetons et de coût sont respectés ;
- une approbation a été donnée par une personne autorisée pour l’artefact et la cible exacts ;
- les tests ou contrôles annoncés ont produit le résultat cité.

## Normaliser les preuves

Conserver les enregistrements d’origine et créer une vue normalisée des événements. Champs possibles : identifiant d’exécution, identifiant d’événement, ordre, date observée, acteur, opération, état avant et après, tentative, identifiant de requête, clé d’idempotence, empreintes d’entrée et de sortie, checkpoint lié, événement parent, statut et référence de preuve.

Mettre « inconnu » ou une valeur absente quand l’information manque. Ne jamais inventer un identifiant, une date, une empreinte, un coût, une approbation ou un résultat.

Vérifier les empreintes ou signatures quand elles existent. Contrôler les identifiants en double, les liens parent cassés, les séquences non croissantes, les transitions d’état impossibles et les trous inexpliqués. Une atteinte à l’intégrité est une contre-preuve pour les affirmations qui dépendent des enregistrements concernés.

## Hiérarchiser les témoins

Préférer le témoin le plus proche de l’effet :

- **Fichier modifié** : contenu actuel et comparaison avec l’état antérieur, pas le récit de l’agent.
- **Test réussi** : résultat complet lié à la version testée, pas la simple invocation de la commande.
- **Effet MCP ou fournisseur** : journal du serveur ou du fournisseur, pas la requête cliente.
- **Checkpoint repris** : checkpoint durable et événement de chargement vérifié, pas la seule présence du fichier.
- **Accord humain** : décision liée à l’artefact et à la cible, pas la demande d’accord.
- **Tâche déployée** : trace de la plateforme et contrôles de santé requis, pas le démarrage.
- **Mémoire utilisée** : lecture versionnée et citation, pas une réponse finale qui ressemble à la mémoire.

Deux agents qui répètent la même déclaration non vérifiée ne sont pas deux témoins indépendants. Une empreinte cryptographique prouve l’identité des octets, pas la justesse du contenu.

## Reconstruire l’exécution

1. Ordonner les événements par liens de causalité et par séquence, les dates ne servant qu’à confirmer.
2. Tracer le chemin des états et marquer chaque trou ou transition illégale.
3. Relier chaque chaîne de reprise par opération logique, identifiant de requête et clé d’idempotence.
4. Relier chaque checkpoint à l’état qu’il contient et à l’événement de reprise qui le consomme.
5. Conserver chaque résultat de branche parallèle et appliquer la règle de jonction déclarée.
6. Suivre les budgets restants à chaque transition. Une réussite après épuisement du budget est une violation de budget.
7. Relier les approbations et les artefacts aux empreintes et cibles exactes.

Ne pas déduire une réussite complète d’un simple libellé final si des prédicats intermédiaires obligatoires manquent.

## Attribuer les verdicts

- **Prouvé** : des preuves authentiques couvrent toutes les occurrences du prédicat et aucune contre-preuve fiable ne subsiste.
- **Partiellement prouvé** : une partie des occurrences ou des champs est prouvée ; nommer la partie non couverte.
- **Contredit** : une preuve fiable contredit le prédicat.
- **Non prouvé** : la preuve est absente, circulaire, non vérifiable ou seulement auto-déclarée.

Utiliser « non prouvé » quand un journal manque, pas « contredit ». Utiliser « contredit » quand la trace montre un contrôle en échec, un effet dupliqué, un approbateur non autorisé, un checkpoint corrompu, une branche obligatoire sautée ou un budget épuisé.

Le verdict global ne peut pas être plus fort que son prédicat obligatoire le plus faible. Un diagnostic facultatif peut rester non prouvé sans faire échouer l’exécution s’il ne faisait pas partie du contrat.

## Format du rapport

Dans cet ordre :

1. **Périmètre et inventaire** : identité de l’exécution, critères déclarés, enregistrements consultés, contrôles d’intégrité.
2. **Registre des affirmations** : une ligne par prédicat, avec verdict et références exactes.
3. **Chronologie reconstruite** : seulement les événements qui changent l’état, les pannes, reprises, checkpoints, jonctions, approbations et livraisons.
4. **Lacunes et contre-preuves** : affirmations touchées et possibilité de récupérer la preuve manquante.
5. **Verdict global** : une phrase et les identifiants des affirmations bloquantes.

Exemple : « partiellement prouvé : les étapes C1 à C18 et la reprise C22 sont prouvées ; la livraison C31 n’est pas prouvée car seule la demande de lancement existe, sans contrôle de santé final. »

## Erreurs fréquentes

- Prendre un code de sortie réussi pour la preuve de la condition métier.
- Compter les reprises comme des opérations logiques distinctes réussies.
- Accepter le résumé d’un autre agent comme corroboration indépendante.
- Dire qu’un checkpoint est reprenable sans avoir vu son chargement vérifié.
- Confondre demande d’accord et accord donné.
- Donner un pourcentage sans dénominateur ni instances manquantes.
- Présenter une instrumentation recommandée comme une preuve de l’exécution passée.

## Limites

- Un audit ne récupère pas un fait qu’aucune source fiable n’a enregistré.
- Un journal fournisseur établit un effet externe sans prouver le raisonnement interne de l’agent.
- Le masquage des secrets et données personnelles peut être nécessaire ; noter ce qui a été masqué et garder des références stables.
- Si collecter une preuve exige de modifier un état externe ou d’exposer des données sensibles, s’arrêter et demander l’autorisation.
