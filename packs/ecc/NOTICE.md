# Catalogue ECC adapté pour NEXUS-01

Source : ECC (everything-claude-code), https://github.com/affaan-m/ECC
Licence : MIT, Copyright (c) 2026 Affaan Mustafa. Voir `LICENSE` dans ce dossier.

Ces fichiers sont des **adaptations** pour NEXUS-01, pas des copies en bloc.
Les méthodes d’origine (planificateur, revue de code, revue sécurité,
verification-loop, search-first, checklists common et TypeScript) ont été
réécrites pour les limites de NEXUS-01 :

- aucun hook, aucun sous-agent, aucun script Bash/jq ;
- outils renommés (`fs_list`, `fs_read_text`, `doc_search`, `web_search`,
  `web_fetch`, `skill_list`, `skill_read`, `shell_run`, MCP) ;
- commandes shell toujours confirmées par l’utilisateur ;
- aucune autorité sur la sécurité ; secrets jamais affichés ;
- synchronisé automatiquement au démarrage de NEXUS-01, avec import manuel
  disponible, après audit, dans la limite de 50 compétences,
  12 000 caractères par compétence et 4 000 caractères par commande ;
- les compétences et commandes restent des textes de méthode : aucun droit
  supplémentaire n’est accordé.
