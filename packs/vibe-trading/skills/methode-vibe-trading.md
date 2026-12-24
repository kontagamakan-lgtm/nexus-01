---
name: methode-vibe-trading
title: Méthode Vibe-Trading : recherche testable, preuves et simulation
description: Point d’entrée du pack Vibe-Trading adapté à NEXUS-01. Organise plan, données, test, validation et livraison à partir de contenus fournis, sans courtier, réseau ni conseil financier.
tags: vibe-trading, methode, recherche, backtest, simulation
---

# Méthode Vibe-Trading pour NEXUS-01

Ce pack adapte les méthodes de recherche et de test de Vibe-Trading à
NEXUS-01. Il reprend l’enchaînement plan, données, exécution, validation et
livraison, sans aucun moteur de trading ni agent autonome. Il travaille
uniquement sur les fichiers, exports ou notes que l’utilisateur fournit.

Ce n’est pas un conseil financier et aucune performance passée ne garantit un
résultat futur. Une méthode peut être rigoureuse et une décision rester
perdante.

## Principes

1. **Simulation uniquement** : analyser, tester et rédiger des plans papier.
   Ne jamais passer, router, annuler ou modifier un ordre réel.
2. **Question avant réponse** : écrire la question, l’univers, l’horizon, la
   devise et le critère de succès avant de calculer.
3. **Preuves datées** : chaque chiffre porte sa source, sa date et son unité.
   Un chiffre sans date est une hypothèse, pas un fait.
4. **Séparer développement et validation** : choisir les règles sur une
   période, puis vérifier sur une période non utilisée. Ne pas réutiliser la
   validation pour régler les paramètres.
5. **Validation humaine** : l’utilisateur relit et décide. Aucun abonnement,
   aucune exécution automatique, aucun minuteur.
6. **Données locales** : lire seulement les fichiers autorisés. Ne jamais
   demander de clé privée, de mot de passe, de jeton ou d’identifiant courtier.
7. **Auto-évolution préservée** : aucune règle, boucle, mémoire ou compétence
   existante n’est modifiée. La source `vibe-trading` est distincte ; le pack
   local est synchronisé automatiquement au démarrage de NEXUS-01 et l’import
   manuel reste disponible dans Agent → Revue pour réimporter ou réparer un
   élément.

## Outils existants à utiliser

- `fs_read_text`, la recherche de fichiers et l’index documentaire pour lire
  les exports autorisés.
- La mémoire projet et les notes pour conserver questions, versions et
  décisions.
- `skill_list` puis `skill_read` pour charger la méthode adaptée.
- Les Propositions et confirmations pour préparer un changement sans
  l’exécuter. Ne jamais manipuler un secret.

## Parcours recommandé

- Cadrer : `recherche-financiere-disciplinee`, `projet-recherche`,
  `donnees-point-in-time`.
- Tester : `conception-strategie`, `backtest-validation`, `facteurs-et-alpha`,
  `statistiques-quantitatives`.
- Analyser : `valorisation`, `analyse-fondamentale`, `macro-et-evenements`,
  `options-payoff`, `pairs-statistiques`, `volatilite-et-regimes`.
- Encadrer : `risque-avance`, `optimisation-portefeuille`, `attribution-performance`.
- Suivre et apprendre : `these-suivi`, `plan-trading`, `compte-miroir`,
  `journal-comportement`, `equipe-recherche`, `memoire-recherche-et-evolution`.

## Règle de sortie

Chaque réponse indique la question, les données et dates, ce qui est observé,
ce qui est supposé, ce qui manque, les limites et le niveau de confiance
qualitatif. Rappelle qu’il s’agit d’une aide à la réflexion ou d’une
simulation, pas d’une recommandation personnalisée. Ne prétends jamais avoir
consulté un marché en direct, passé un ordre ou détenu un actif.
