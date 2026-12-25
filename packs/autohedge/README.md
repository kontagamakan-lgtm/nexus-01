# Pack AutoHedge adapté

Ce pack reprend les méthodes d’analyse de marché, de gestion du risque et de
revue de décision d’AutoHedge (`github.com/The-Swarm-Corporation/AutoHedge`,
version `0.1.5`, commit `c549c7950da112286e76725d49f6a25de8fa99bd`,
The Swarm Corporation, licence MIT, Copyright (c) 2023 Eternal Reclaimer) et
les adapte en français à NEXUS-01. Aucun code source n’est copié ni exécuté :
les textes sont originaux.

Ce pack n’est pas un service de trading et ne fournit pas de conseil en
investissement. Il aide à organiser une réflexion à partir de données et de
documents fournis par l’utilisateur. Les performances passées, réelles ou
simulées, ne garantissent pas les résultats futurs.

## Contenu

- 14 compétences : méthode AutoHedge, thèse de marché, contradiction et
  renversement, analyse quantitative, sentiment et actualités, risque et
  dimensionnement, portefeuille et corrélation, exécution et ordre papier,
  simulation et journal, tenue de marché et inventaire, données et sources,
  actifs numériques, gouvernance et limites, post-mortem et apprentissage.
- 6 commandes : `/autohedge-these`, `/autohedge-quant`, `/autohedge-risque`,
  `/autohedge-ordre`, `/autohedge-journal` et `/autohedge-audit`.

## Rôle

Le pack sert à poser une thèse testable, chercher ce qui la contredit,
interpréter des indicateurs sans surconfiance, lire un sentiment sans se
laisser porter, évaluer perte maximale et exposition, simuler un portefeuille,
décrire un ordre papier, auditer un backtest et un journal, comprendre la
tenue de marché, contrôler les sources, encadrer les actifs numériques,
fixer des limites humaines et tirer un post-mortem. Il lit uniquement les
fichiers autorisés ou fournis. Aucun outil agent supplémentaire n’est ajouté.

## Ce qui est retiré d’AutoHedge

Le trading autonome et l’exécution d’ordres réels sont retirés, avec les
outils d’achat, de vente, d’ordres et de portefeuille, la clé privée de
portefeuille, les places Solana, Coinbase et autres, les protocoles et API de
marché, les recherches de jetons et prix Jupiter, Massive, Polygon, Yahoo,
Exa, les agents LLM GPT-4o et GPT-4.1, les fournisseurs OpenAI et Anthropic,
les clés API et variables d’environnement, l’interface CLI, le cadre Swarms,
les dépendances Python, les webhooks, le moniteur de transactions Bitcoin en
temps réel, les simulations avec prix de repli inventé, les journaux CSV
d’exemple et tout téléchargement ou envoi de données. Le pack est du Markdown
seul, sans script, sans asset et sans appel réseau.

## Import et auto-évolution

Le pack local est synchronisé automatiquement au démarrage de NEXUS-01.
L’import manuel reste disponible dans **Agent → Revue** pour réimporter ou
réparer un élément, audité (`autohedge_import` et `autohedge_import_blocked`),
avec manifeste SHA-256 et épingles, sans jamais écraser une entrée existante.
Si deux packs ont le même nom, le premier garde son nom et le second reçoit un
alias suffixé par sa source ; si le nom est déjà pris par l’auto-évolution,
l’entrée existante est conservée et le pack reçoit un alias suffixé par sa
source. Les deux versions restent lisibles. La source `autohedge` est distincte
de l’auto-évolution. Les compétences et commandes de l’auto-évolution ne sont
pas modifiées. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.
Aucun outil, onglet, scénario ou droit nouveau.
Aucune synchronisation GitHub automatique et aucune connexion à un courtier
ou à une blockchain n’existent.

## Licence

MIT License, Copyright (c) 2023 Eternal Reclaimer. Voir `LICENSE`,
`NOTICE.md` et `provenance.md`.
