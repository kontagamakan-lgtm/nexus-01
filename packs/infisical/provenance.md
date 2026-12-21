# Provenance du pack Infisical

- Source principale : dépôt `Infisical/ai-skills`,
  https://github.com/Infisical/ai-skills, licence MIT, Copyright (c) 2026 Infisical Inc.
- Date du snapshot : 21 décembre 2026.
- Documentation officielle de référence consultée le 21 décembre 2026 : CLI Infisical
  (`secrets-manager run`, `secrets-manager secrets export --format=json` et anciens
  `run`/`export`), API v4 (`/api/v1/auth/universal-auth/login` et `/api/v4/secrets`),
  configuration de l’Agent YAML (`exit-after-auth`, révocation des identifiants à
  l’arrêt), guide de licence et dépôt du serveur MCP `@infisical/mcp` version 0.1.0
  (Apache-2.0).
- Adaptation : cinq compétences distillées et réécrites en français pour NEXUS-01,
  deux commandes originales `/infisical-plan` et `/infisical-diagnostic`, exemples
  factices placés dans `reference/` non importable.
- Volume retenu : 5 compétences et 2 commandes importables, plus `README.md`,
  `NOTICE.md`, `provenance.md`, `LICENSE` et deux fiches `reference/`. Aucun script
  exécutable.
- Mise à jour : manuelle uniquement, sans synchronisation GitHub automatique ; version
  1.0.0 du 21 décembre 2026. Toute modification des fichiers importables est détectée par
  le manifeste et les épingles SHA-256.
- Limites : le pack documente des procédures et ne délivre aucun droit. Les fonctions
  avancées dépendent de l’édition et de la licence Infisical. Le serveur MCP n’est pas
  embarqué et la synchronisation vers les pools de clés de NEXUS-01 reste manuelle.
