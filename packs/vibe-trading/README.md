# Pack Vibe-Trading adapté

Ce pack reprend des méthodes de recherche financière, de test statistique, de
valorisation et de journal de Vibe-Trading (github.com/HKUDS/Vibe-Trading,
version `0.1.21`, commit `3177e156e4914069669779e0734396a993195b30`,
Copyright (c) 2026 Vibe-Trading Contributors, licence MIT) et les adapte en
français à NEXUS-01. Aucun code source, aucun facteur préconstruit, aucun
script et aucune formule exécutable ne sont copiés : les textes sont originaux.

Ce pack est une aide à la recherche et à la simulation. Il ne fournit pas de
conseil en investissement, ne prédit pas les prix et ne garantit aucun
rendement. Les performances passées, réelles ou simulées, ne garantissent pas
les résultats futurs.

## Contenu

- 23 compétences : méthode Vibe-Trading, recherche financière disciplinée,
  projet de recherche, suivi de thèse, plan de trading, conception de
  stratégie, validation de backtest, facteurs et alpha, statistiques
  quantitatives, attribution de performance, risque avancé, options et payoff,
  paires statistiques, volatilité et régimes, valorisation, analyse
  fondamentale, macro et événements, optimisation de portefeuille, compte
  miroir, journal comportemental, données point-in-time, équipe de recherche
  et mémoire de recherche.
- 8 commandes : `/vibe-recherche`, `/vibe-backtest`, `/vibe-facteurs`,
  `/vibe-risque`, `/vibe-options`, `/vibe-portefeuille`, `/vibe-journal` et
  `/vibe-evolution`.

## Rôle de chaque ajout

Le pack sert à formuler une question testable, vérifier les données, écrire
une règle avant de la tester, séparer échantillon de développement et
validation, mesurer les coûts, contrôler les biais et le hasard, expliquer la
performance, mesurer le risque extrême, analyser des options ou des paires,
valoriser une entreprise, suivre un journal, extraire une règle personnelle
et conserver les leçons sans modifier l’auto-évolution. Il lit uniquement les
fichiers autorisés ou fournis. Aucun outil agent supplémentaire n’est ajouté.

## Ce qui est retiré de Vibe-Trading

Tout ce qui exécute, connecte ou automatise est retiré : les 20 connecteurs de
courtiers et l’exécution réelle, les ordres et comptes réels, les clés API et
identifiants, les fournisseurs de données de marché et de modèles, les agents
LLM externes, les serveurs API et MCP, les canaux de messagerie, les
planifications et notifications, l’interface web et bureau, le CLI, les
dépendances Python et Node, les chargeurs de données, les moteurs de backtest
et d’options exécutables, les scripts, les modèles de langage, les journaux
d’exemple, les prix de repli inventés, la synchronisation GitHub automatique
et toute promesse d’apprentissage autonome. Les méthodes purement graphiques
et prédictives sans preuve robuste (vagues d’Elliott, harmoniques, Chanlun,
Smart Money Concepts, bougies et Ichimoku présentés comme signaux certains)
sont aussi écartées. Le pack est du Markdown seul, sans script, sans asset et
sans appel réseau.

## Import et auto-évolution

Le pack local est synchronisé automatiquement au démarrage de NEXUS-01.
L’import manuel reste disponible dans **Agent → Revue** pour réimporter ou
réparer un élément, audité (`vibe_trading_import` et
`vibe_trading_import_blocked`), avec manifeste SHA-256 et épingles, sans
jamais écraser une entrée existante. La source `vibe-trading` est distincte de
l’auto-évolution. Les compétences, règles et commandes de l’auto-évolution ne
sont pas modifiées. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.
Aucun outil, onglet, scénario ou droit nouveau. Aucune synchronisation GitHub
automatique et aucune connexion à un courtier n’existent.

## Licence

MIT License, Copyright (c) 2026 Vibe-Trading Contributors. Voir `LICENSE`,
`NOTICE.md` et `provenance.md`.
