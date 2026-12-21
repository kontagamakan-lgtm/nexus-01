# Provenance du pack AFFiNE

- Source d’inspiration : dépôt `toeverything/affine`,
  https://github.com/toeverything/affine, branche `canary`, version `0.27.5`
  (dernière release `v0.27.4`), consultée le 21 décembre 2026.
- Licence source : MIT pour le code hors `packages/backend` et
  `packages/common/native` (Copyright (c) 2022-present TOEVERYTHING PTE. LTD.
  and affiliates) ; licence AFFiNE Enterprise Edition (EE) pour ces deux dossiers
  et pour le plugin Copilot/MCP du serveur. Voir `LICENSE` et `NOTICE.md`.
- Concepts retenus : structure wiki et base de connaissances, journal
  quotidien, plan de tableau blanc « Edgeless » (version légère en Mermaid ou
  SVG), tables et vues (version Markdown), modèles de documents, assistant
  documentaire par étapes avec validation humaine, liens et recherche locale.
- Adaptation : textes originaux en français pour NEXUS-01, sans copie du code,
  des prompts ou des assets AFFiNE. Les paquets `@blocksuite/*` (MIT) ne sont
  pas installés dans le bundle. Le POC d’éditeur de blocs local reprend les
  idées de blocs et les adaptateurs Markdown/HTML/PDF sans dépendance lourde.
- Volume importable : 5 compétences et 2 commandes. Documentation non
  importable : `README.md`, `NOTICE.md`, `provenance.md`, `LICENSE` et
  `reference/mcp-externe.md`.
- Mise à jour : manuelle uniquement, sans synchronisation GitHub automatique ;
  version `1.0.0` du 21 décembre 2026. Toute modification des fichiers
  importables est détectée par le manifeste et les épingles SHA-256.
- Limites : le pack est une méthode documentaire, sans nouvel outil agent,
  sans nouvel onglet et sans scénario supplémentaire. Le backend serveur,
  le natif et le Copilot AFFiNE restent sous licence EE et ne sont pas
  réutilisables dans NEXUS-01. La connexion MCP à un AFFiNE auto-hébergé reste
  une intégration externe future, non branchée.
