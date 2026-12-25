# Notice du pack Superpowers adapté

Ce dossier adapte en français la méthode Superpowers publiée par Jesse Vincent
sous licence MIT.

- Source : https://github.com/obra/superpowers
- Commit source : `522986dabe61efd8bee711a6ffe30df679cf6195`
- Licence source : MIT, Copyright (c) 2025 Jesse Vincent
- Licence du pack : MIT, voir `LICENSE`
- Adaptation : NEXUS-01, 23 décembre 2026

## Ce qui est adapté

Les quinze méthodes principales et les six commandes sont réécrites en français
pour les outils réels de NEXUS-01 : `skill_list`, `skill_read`, `shell_run`
avec confirmation, `proposal_create`, les traces, l’audit et les évaluations.
Le vocabulaire reste celui de NEXUS-01 et ne crée aucun droit nouveau.

## Ce qui est retiré du dépôt source

- Les greffons et manifestes d’installation pour Claude Code, Codex, Cursor,
  Devin, Gemini CLI, Hermes, Kimi, Muse, OpenCode, Pi et Qwen.
- Les scripts de hook, notamment le démarrage de session, et l’injection
  automatique de consignes anglaises dans chaque conversation.
- La télémétrie, le logo Prime Radiant et le compagnon visuel qui ouvre un
  serveur et un navigateur.
- Les outils de sous-agents, les appels à des agents externes et les modèles
  de sous-agents propres aux plateformes d’origine.
- Les commandes automatiques de création de worktree, de commit, de fusion,
  de poussée et de pull request sans accord humain.
- Les tests, scripts, paquets npm, assets et fichiers de développement du
  dépôt source.

## Règles conservées

Le pack reste du Markdown statique. Il ne contient aucun script, aucun hook,
aucune balise active et aucun accès réseau. Le pack local est synchronisé
automatiquement au démarrage de NEXUS-01 et l’import manuel reste disponible ;
chaque import est audité, épinglé par SHA-256 et n’écrase jamais une entrée
existante. La source
`superpowers` est distincte de l’auto-évolution. Le pack n’ajoute aucun outil
agent, aucun onglet et aucun scénario par défaut.
