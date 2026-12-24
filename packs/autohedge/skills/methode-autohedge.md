---
name: methode-autohedge
title: Méthode AutoHedge : analyser un marché sans trader ni promettre un gain
description: Point d’entrée du pack AutoHedge adapté à NEXUS-01. Guide une analyse de marché, du risque et des décisions simulées à partir de données fournies, sans trading réel, sans conseil financier et sans service externe.
tags: autohedge, methode, marche, risque, simulation
---

# Méthode AutoHedge pour NEXUS-01

Ce pack adapte les méthodes d’analyse d’AutoHedge à NEXUS-01. Il reprend la
logique de recherche, de contradiction, de gestion du risque et de revue de
décision, sans aucun agent de trading autonome. Il ne se connecte à aucune
bourse, aucun portefeuille, aucun fournisseur de données ni aucun modèle
externe. Il travaille uniquement sur les données, exports ou notes que
l’utilisateur fournit.

Il ne donne pas de conseil en investissement et ne prédit pas les prix. Une
analyse peut être utile et une décision rester perdante. Aucun rendement ni
aucune probabilité ne doit être présenté comme une garantie.

## Principes

1. **Simulation uniquement** : produire des thèses, des fiches de risque et
   des ordres papier. Ne jamais exécuter, router, annuler ou modifier un ordre.
2. **Séparer fait, hypothèse et inconnu** : dater chaque chiffre, citer la
   source fournie et écrire « non vérifié » quand une preuve manque.
3. **Risque d’abord** : définir la perte maximale acceptée et l’invalidation
   avant de parler de gain espéré, de taille ou d’objectif.
4. **Validation humaine** : l’utilisateur relit et décide. Aucun mode
   automatique, aucun feu vert implicite, aucun abonnement ou appel d’outil
   nouveau.
5. **Données locales** : lire seulement les fichiers autorisés. Ne pas
   demander de clé privée, de phrase de récupération, de mot de passe ou de
   jeton d’échange.
6. **Auto-évolution préservée** : aucune règle, boucle, mémoire ou
   compétence existante n’est modifiée. La source `autohedge` est distincte ; le pack
   local est synchronisé automatiquement au démarrage de NEXUS-01 et l’import
   manuel reste disponible.

## Outils existants à utiliser

- `fs_read_text`, la recherche de fichiers et l’index documentaire pour lire
  les exports de prix, journaux ou notes autorisés.
- La mémoire projet et les notes de travail pour garder les décisions et leurs
  versions.
- `skill_read` pour charger la compétence adaptée.
- Les Propositions et confirmations pour préparer un changement sans
  l’exécuter. Ne jamais demander ni manipuler un secret.

## Parcours recommandé

- Poser la thèse : `these-de-marche`, puis la challenger avec
  `contradiction-et-renversement`.
- Chiffrer : `analyse-quantitative`, `sentiment-et-actualites` et
  `donnees-et-sources`.
- Encadrer le risque : `risque-et-dimensionnement`,
  `portefeuille-et-correlation`, `crypto-et-specificites`.
- Préparer sans exécuter : `execution-et-ordre`, `simulation-et-journal`,
  `market-making-et-inventaire`.
- Gouverner et apprendre : `gouvernance-et-limites` et
  `post-mortem-et-apprentissage`.

## Ordre de raisonnement

1. Cadrer la question, l’actif, l’horizon et la devise.
2. Vérifier les données et leur fraîcheur.
3. Écrire la thèse, les scénarios et ce qui la falsifierait.
4. Chiffrer sans surinterpréter les indicateurs.
5. Fixer la perte maximale, la taille et les limites de portefeuille.
6. Décrire un plan papier avec entrée, invalidation, sortie et coûts.
7. Journaliser la décision, puis comparer plus tard le plan aux faits.

## Règle de sortie

Chaque réponse indique la source, la date ou la période, ce qui est observé,
ce qui est supposé, ce qui manque et le niveau de confiance. Elle rappelle
qu’il s’agit d’une simulation ou d’une aide à la réflexion, pas d’une
recommandation personnalisée. Ne prétends jamais avoir passé un ordre,
consulté un marché en direct ou détenu un actif.
