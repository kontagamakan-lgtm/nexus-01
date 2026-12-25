# Provenance du pack AutoHedge

- Dépôt source : https://github.com/The-Swarm-Corporation/AutoHedge
- Commit analysé : `c549c7950da112286e76725d49f6a25de8fa99bd`
- Date du commit source : 5 mars 2026
- Version source : 0.1.5
- Licence : MIT License
- Titulaire : Copyright (c) 2023 Eternal Reclaimer
- Fichier de licence copié : `LICENSE`
- Adaptation : textes français originaux pour NEXUS-01, Markdown seul.

## Éléments repris comme concepts

Recherche de marché et thèse, contradiction et preuves, analyse quantitative
et indicateurs, sentiment et actualités, risque et dimensionnement,
corrélation et portefeuille, fiche d’ordre papier, journal et backtest,
simulation de tenue de marché, qualité et provenance des données, risques des
actifs numériques, gouvernance et validation humaine, post-mortem.

## Éléments retirés

Toute l’exécution et l’automatisation d’AutoHedge : trading autonome, ordres
réels, clé privée de portefeuille, outils Jupiter et places d’échange,
fournisseurs de données et de modèles, agents LLM, cadre Swarms, CLI,
dépendances Python, appels réseau, surveillance de transactions Bitcoin,
prix de repli inventés dans les simulations, journaux d’exemple et
synchronisation automatique.

## Mise à jour

Aucune mise à jour automatique n’existe. Pour mettre à jour le pack, un humain
remplace les fichiers Markdown, régénère `manifest.json`, vérifie le diff, puis
réimporte avec l’option `allowRepin`. Une empreinte différente sans `allowRepin`
refuse l’import et écrit un événement d’audit `autohedge_import_blocked`.

## Limites

Le pack ne contient ni outil de sous-agent, ni serveur, ni client de marché,
ni portefeuille, ni minuteur, ni hook, ni script exécutable, ni appel réseau.
Il ne remplace pas une plateforme de marché et ne fournit pas de conseil en
investissement. Il aide à analyser, encadrer et simuler à partir de contenus
fournis ou déclarés, sans passer d’ordre ni modifier de données réelles.
