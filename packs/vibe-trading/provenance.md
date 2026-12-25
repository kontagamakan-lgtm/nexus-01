# Provenance du pack Vibe-Trading

- Dépôt source : https://github.com/HKUDS/Vibe-Trading
- Commit analysé : `3177e156e4914069669779e0734396a993195b30`
- Date du commit source : 24 décembre 2026
- Version source : 0.1.21
- Licence : MIT License
- Titulaire : Copyright (c) 2026 Vibe-Trading Contributors
- Fichier de licence copié : `LICENSE`
- Adaptation : textes français originaux pour NEXUS-01, Markdown seul.

## Éléments repris comme concepts

Recherche financière et discipline de preuve, gestion de projets de recherche,
suivi de thèse, plan de trading, conception de stratégie, validation de
backtest, facteurs et alpha, statistiques quantitatives, attribution de
performance, risque avancé, options et payoff, paires statistiques,
volatilité et régimes, valorisation, analyse fondamentale, macro et
événements, optimisation de portefeuille, compte miroir, journal
comportemental, données point-in-time, équipe de recherche et mémoire de
recherche avec décroissance.

## Éléments retirés

Toute l’exécution et l’automatisation de Vibe-Trading : courtiers, ordres
réels, comptes, clés API, fournisseurs de données et de modèles, agents LLM
externes, serveurs, canaux, planifications, CLI, interfaces, dépendances,
scripts, moteurs exécutables, journaux d’exemple, prix de repli inventés,
synchronisation automatique et méthodes graphiques prédictives non robustes.

## Mise à jour

Aucune mise à jour automatique depuis GitHub n’existe ; le pack local est
synchronisé automatiquement au démarrage de NEXUS-01. Pour mettre à jour le
contenu, un humain remplace les fichiers Markdown, régénère `manifest.json`,
vérifie le diff, puis réimporte avec l’option `allowRepin`. Une empreinte
différente sans `allowRepin` refuse l’import et écrit un événement d’audit
`vibe_trading_import_blocked`.

## Limites

Le pack ne contient ni outil de sous-agent, ni serveur, ni client de marché,
ni portefeuille, ni minuteur, ni hook, ni script exécutable, ni appel réseau.
Il ne remplace pas une plateforme de marché et ne fournit pas de conseil en
investissement. Il aide à analyser, tester et simuler à partir de contenus
fournis ou déclarés, sans passer d’ordre ni modifier de données réelles.
