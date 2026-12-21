# Connexion MCP à un AFFiNE auto-hébergé — non activée

Cette fiche est une documentation, pas une compétence importable.

## Constat

- Le serveur MCP d’AFFiNE se trouve dans `packages/backend/server` (plugin
  Copilot), sous licence **AFFiNE Enterprise Edition (EE)**. Il est activé
  avec les fonctions Copilot du serveur.
- Son adresse est propre à chaque espace de travail :
  `/api/workspaces/:workspaceId/mcp`, avec des identifiants et des modes
  d’accès. Ce n’est pas une API ouverte et stable pour un client autonome.
- Le client MCP de NEXUS-01 démarre des serveurs en **stdio** avec une liste
  blanche d’outils. Il n’envoie pas de requêtes HTTP vers un serveur MCP
  distant.

## Décision pour NEXUS-01

Ne pas ajouter cette connexion maintenant : elle imposerait un transport HTTP
et une gestion d’identifiants supplémentaires, tout en dépendant d’un serveur
AFFiNE sous licence EE. Aucun code du backend AFFiNE n’est repris.

## Piste future

Si un AFFiNE auto-hébergé est déjà exploité avec une licence valide, une
intégration externe pourrait être étudiée plus tard avec :

- un transport HTTP dédié, séparé du client stdio actuel ;
- une liste blanche d’outils en lecture seule par défaut ;
- des identifiants stockés dans un artefact scellé, jamais dans les réglages ;
- une confirmation humaine et un audit pour chaque appel ;
- aucun nouvel outil agent, onglet ou scénario par défaut.

Toujours 62 outils, 12 onglets et 21 scénarios par défaut. Cette fiche ne
modifie pas le transport MCP de NEXUS-01.
