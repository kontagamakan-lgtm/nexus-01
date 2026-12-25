# Notice du pack AutoHedge adapté

## Source

- Projet : AutoHedge
- Dépôt source : https://github.com/The-Swarm-Corporation/AutoHedge
- Commit analysé : `c549c7950da112286e76725d49f6a25de8fa99bd` (version 0.1.5)
- Date du commit source : 5 mars 2026
- Licence source : MIT License
- Titulaire indiqué dans la licence : Copyright (c) 2023 Eternal Reclaimer
- Auteur du paquet : Kye Gomez / The Swarm Corporation
- Fichier de licence : `LICENSE`, copié du dépôt source
- Adaptation : textes français originaux pour NEXUS-01, sans copie de code

## Concepts retenus

Pipeline de direction, d’analyse quantitative, de sentiment, de risque et
d’exécution ; thèse de marché, catalyseurs et scénarios ; contradiction de la
thèse ; moyennes mobiles, RSI, bandes de Bollinger, volatilité, momentum,
retour à la moyenne, support, résistance et pivot ; scores de confiance ;
sentiment des actualités, des réseaux et des institutionnels ; thèmes,
changements de sentiment et signaux contrariens ; dimensionnement,
drawdown, exposition, corrélation, liquidité, VaR, Expected Shortfall et
grecques ; types d’ordres, niveaux, durée et coûts ; journalisation des
décisions ; simulation de tenue de marché avec spread, inventaire et
exposition maximale ; sources de données de marché et réponses partielles ;
actifs numériques, identifiants, liquidité, frais et garde ; gouvernance,
journal d’audit et validation humaine ; post-mortem.

## Éléments retirés

Trading autonome et exécution réelle ; outils d’achat, de vente, d’ordre et
de portefeuille ; clé privée de portefeuille ; connexions Solana, Coinbase,
places centralisées et décentralisées ; API Jupiter, Massive, Polygon, Yahoo
Finance et Exa ; agents LLM GPT-4o et GPT-4.1 ; fournisseurs OpenAI et
Anthropic ; clés API et variables d’environnement ; CLI et REPL ; cadre
Swarms ; dépendances Python et Poetry ; webhooks et appels réseau ; moniteur
de transactions Bitcoin en temps réel ; prix de repli synthétiques dans les
simulations ; journaux CSV d’exemple ; diffusion ou synchronisation
automatique.

## Frontière avec l’auto-évolution

La source `autohedge` est distincte de l’auto-évolution. Le pack n’ajoute
aucun outil, aucun onglet, aucun scénario par défaut et aucun droit
supplémentaire. Les règles de sécurité, les confirmations, le HITL, le
périmètre autorisé et le chiffrement local restent inchangés. Les méthodes ne
se connectent à aucun service, ne passent aucun ordre, ne signent aucune
transaction et ne modifient aucune position ni donnée de marché réelle.

## Avertissement

Le pack est une aide pédagogique et méthodologique. Il ne donne pas de conseil
en investissement, ne prédit pas les prix et ne garantit aucun résultat. Une
perte en capital reste possible, y compris au-delà du montant prévu en cas de
levier, de gap ou de liquidité insuffisante.

## Audit

La synchronisation automatique au démarrage et l’import manuel écrivent `autohedge_import`. Un manifeste invalide ou une
empreinte altérée écrit `autohedge_import_blocked` et refuse l’import, sauf
réimport explicite avec `allowRepin`. Voir `provenance.md`.
