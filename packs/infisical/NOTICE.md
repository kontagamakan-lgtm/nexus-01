# Notice du pack Infisical

Ce pack distille en français les compétences du dépôt `Infisical/ai-skills`
(https://github.com/Infisical/ai-skills), Copyright (c) 2026 Infisical Inc., distribué
sous licence MIT (voir `LICENSE`).

Snapshot consulté le 21 décembre 2026. Aucune synchronisation automatique avec GitHub
n’est prévue.

## Adaptations

- Cinq compétences françaises originales, condensées et réorganisées pour NEXUS-01 à
  partir des thèmes installation et CLI, Agent, API, contrôle d’accès et auto-hébergement
  d’`Infisical/ai-skills` : `infisical-installation-cli`, `infisical-agent`,
  `infisical-api`, `infisical-controle-acces`, `infisical-auto-hebergement`.
- Deux commandes originales rédigées pour NEXUS-01 : `/infisical-plan` et
  `/infisical-diagnostic`.
- Documentation non importable dans `reference/` avec exemples factices, sans script
  exécutable.
- Manifeste déterministe et épingles SHA-256 dans `pack-pins.json` après synchronisation automatique au démarrage ou import manuel.

## Éléments écartés

- Fichiers sources anglais, scripts, assets, workflows GitHub et automatisations.
- Serveur MCP `@infisical/mcp` : non embarqué, Apache-2.0, à installer séparément si le
  besoin est réel.
- Toute valeur réelle de secret, de jeton ou d’identifiant.

## Licence et limites

La licence MIT ci-jointe couvre les compétences sources et leurs adaptations textuelles.
Infisical, sa CLI, son Agent, son API, son serveur MCP et ses images auto-hébergées
restent soumis à leurs propres licences, éditions et conditions. Certaines fonctions
décrites (secrets dynamiques, synchronisations, fédération d’identité, conformité
renforcée, images spécifiques) dépendent d’une offre payante ou Enterprise : vérifier la
documentation officielle avant usage. Le pack ne contient aucun secret et ne donne aucun
droit supplémentaire aux outils de NEXUS-01. Il ne configure pas les fournisseurs de
NEXUS-01, qui lisent leurs clés dans leur stockage chiffré et leurs pools.
