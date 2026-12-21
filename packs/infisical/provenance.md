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

## Vérification réelle du 21 décembre 2026

- Environnement : Windows, Node.js 24.20.0, npm 11.19.0, Electron 45.7.0, accès réseau à
  `https://app.infisical.com`. Les paquets officiels `@infisical/cli@0.46.3` et
  `@infisical/mcp@0.1.0` (Apache-2.0) ont été installés dans un dossier temporaire hors
  du dépôt, puis supprimés. Aucun paquet externe n’est embarqué dans NEXUS-01.
- CLI 0.46.3 : `infisical --version` répond `infisical version 0.46.3`. Les options
  `secrets-manager secrets export --format=json --projectId=… --env=… --path=…` sont
  reconnues, mais `--recursive` y est refusé (`unknown flag: --recursive`). Le mode
  récursif utilise donc `secrets-manager secrets get --output=json --recursive`, qui
  expose cette option. Sans session de connexion, la CLI lance un flux de connexion
  interactif puis échoue code 1 ; NEXUS-01 renvoie une erreur `INFISICAL_CLI` masquée.
- API réelle : avec une identité factice, `https://app.infisical.com` répond 401 et
  NEXUS-01 renvoie seulement `INFISICAL_AUTH` sans identifiant ni secret client.
- MCP 0.1.0 : le paquet officiel ne démarre que si `require.main === module`. Le premier
  essai par import dynamique ne lançait donc aucun serveur ; le lanceur charge maintenant
  le point d’entrée avec `Module._load(…, null, true)`. Le vrai serveur répond
  `initialize` (`Infisical` 0.1.0) et `tools/list` expose exactement `list-secrets`,
  `list-folders` et `list-projects`. Avec une identité factice, `list-projects` renvoie
  une erreur 401 propre ; le secret client n’apparaît pas dans stderr ni dans la réponse
  (le journal d’audit du paquet y mentionne seulement l’identifiant client).
- Artefact scellé : le helper Electron utilisait un dossier `userData` temporaire et ne
  pouvait pas relire la clé `safeStorage` stockée dans le `Local State` du dossier de
  données. Il utilise maintenant le même dossier que NEXUS-01 ; un scellement réel par
  Electron 45.7.0 suivi d’un `tools/list` via le lanceur a réussi.
- Limites rencontrées : aucun compte Infisical, aucune session CLI connectée, aucune
  identité machine ni projet de test réel n’étaient disponibles dans l’environnement.
  Le démon Docker n’était pas démarré, donc aucun projet auto-hébergé n’a été lancé.
  Les succès réels de lecture de secrets (CLI, API et outils MCP avec valeurs) et
  l’écriture réelle dans un pool de clés n’ont pas pu être observés avec un vrai projet ;
  ces chemins restent couverts par les tests simulés. Une connexion CLI interactive doit
  être établie au préalable (ou une identité machine utilisée en mode API).
