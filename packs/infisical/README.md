# Pack Infisical

Ce pack documente l’exploitation d’Infisical avec une identité machine, la livraison de
secrets à des scripts externes avec la CLI ou l’Agent, l’API v4, le contrôle d’accès et
l’auto-hébergement. Il contient cinq compétences distillées en français depuis
`Infisical/ai-skills` et deux commandes originales pour NEXUS-01.

Aucun script exécutable, aucun binaire et aucun asset ne sont inclus. Le pack
local est synchronisé automatiquement au démarrage de NEXUS-01. L’import manuel
reste disponible et audité dans l’onglet **Revue** pour réimporter ou réparer un
élément, sans jamais écraser une entrée existante. Aucune synchronisation
automatique avec GitHub n’est effectuée. Si deux packs ont le même nom, le
premier garde son nom et le second reçoit un alias suffixé par sa source ; si
le nom est déjà pris par l’auto-évolution, l’entrée existante est conservée et
le pack reçoit un alias suffixé par sa source. Les deux versions restent
lisibles.

## Ce que ce pack ne fait pas

- Il ne configure pas les fournisseurs de NEXUS-01 : ceux-ci lisent leurs clés dans leur
  stockage chiffré et dans les pools de clés du modèle. Infisical est une source de gestion
  distincte, reliée uniquement par la synchronisation manuelle de la carte Paramètres ou de
  la fenêtre de pool de clés.
- Il ne modifie ni `apiKey`, ni `providers`, ni `mcpServers`, ni `vault.enc`.
- Il n’ajoute aucun outil agent, aucun onglet et aucun scénario. Les commandes servent de
  checklists et ne donnent aucun droit supplémentaire.

## Fichiers importables

- `skills/infisical-installation-cli.md` : installation et vérification de la CLI,
  identité machine, `secrets-manager run`, `secrets-manager secrets export --format=json`,
  anciens `run` et `export`, et bonnes pratiques de manipulation.
- `skills/infisical-agent.md` : Agent YAML, modèles Go, fichiers `.env`, `exit-after-auth`,
  révocation à l’arrêt et limites de licence.
- `skills/infisical-api.md` : mode simple CLI ou mode avancé API v4 avec identité machine
  Universal Auth, lecture et synchronisation manuelle vers les pools de clés.
- `skills/infisical-controle-acces.md` : rôles intégrés, permissions granulaires
  (description sans lecture de valeur, lecture de valeur), identités machine et revue.
- `skills/infisical-auto-hebergement.md` : conteneurs, PostgreSQL, Redis avec politique
  sans éviction, clé de chiffrement, sauvegardes, haute disponibilité et limites de licence.
- `commands/infisical-plan.md` : commande `/infisical-plan` pour choisir la méthode,
  définir l’identité machine, la livraison, le diagnostic et les limites.
- `commands/infisical-diagnostic.md` : commande `/infisical-diagnostic` pour qualifier un
  symptôme sans jamais exposer de valeur sensible.

## Documentation non importable

- `README.md`, `NOTICE.md`, `provenance.md` et `LICENSE` : présentation, attribution,
  provenance datée et licence MIT des compétences sources.
- `reference/cli-agent.md` : exemples détaillés de commandes CLI, d’export JSON, de fichiers
  `.env` et de configuration YAML de l’Agent, avec valeurs factices uniquement.
- `reference/mcp-lecture-seule.md` : dépannage MCP en lecture seule et masqué avec le
  serveur officiel `@infisical/mcp` 0.1.0, le lanceur scellé et la liste blanche d’outils.

Le dossier `reference/` n’est jamais importé comme compétence ou commande : seuls
`skills/*.md` et `commands/*.md` figurent dans le manifeste.

## Installation et CLI

La CLI actuelle expose `infisical secrets-manager run -- <commande>` pour injecter les
secrets dans un processus enfant et
`infisical secrets-manager secrets export --format=json --projectId=<projet> --env=<environnement> --path=<dossier>`
pour obtenir un JSON. Les anciennes versions utilisent encore `infisical run` et
`infisical export`. Vérifier la version installée avec `infisical --version` avant de
choisir la syntaxe.

L’export JSON ne doit jamais être affiché dans un terminal partagé, un journal ou une
trace. La synchronisation NEXUS-01 le lit en mémoire, n’en conserve que les noms et les
indices masqués, et ajoute les secrets choisis au pool de clés chiffré du modèle ciblé.

## Agent YAML et livraison externe

L’Agent authentifie une identité machine, renouvelle son jeton et rend des fichiers avec
des modèles Go. Pour un conteneur d’initialisation, `exit-after-auth` permet de rendre les
secrets une fois puis de s’arrêter. Pour un service long, la révocation des identifiants à
l’arrêt nettoie le jeton ou le bail. Les exemples commentés sont dans
`reference/cli-agent.md` et ne contiennent aucune valeur réelle.

Les fichiers rendus restent des secrets en clair sur l’hôte : protéger leur répertoire,
leurs sauvegardes et les journaux. Les fonctions avancées (secrets dynamiques,
synchronisations, conformité renforcée, fédération d’identité) dépendent de l’édition et
de la licence Infisical ; vérifier la documentation officielle avant de les promettre.

## Synchronisation manuelle (Phase 2)

La carte **Paramètres → Infisical** configure un artefact scellé `infisical.json` séparé
des réglages. Elle propose deux modes :

- **Simple (CLI)** : exécute `infisical secrets-manager secrets export --format=json` avec
  le projet, l’environnement et le dossier choisis ; en mode récursif, utilise
  `secrets-manager secrets get --output=json --recursive` car la CLI 0.46.3 refuse
  `--recursive` sur `export`. Une session CLI connectée est nécessaire.
- **Avancé (API v4)** : échange l’identifiant et le secret client d’une identité machine
  Universal Auth contre un jeton, puis lit les secrets par l’API v4.

Les valeurs ne sont jamais renvoyées à l’interface : seuls des compteurs (récupérés,
sélectionnés, ajoutés, doublons, refusés, plafonnés) et des indices masqués sont affichés.
Le bouton **Synchroniser depuis Infisical** de la fenêtre de pool de clés de **Modèles**
utilise la même configuration pour le modèle ouvert.

## Dépannage MCP en lecture seule (Phase 3)

Le serveur officiel `@infisical/mcp` version 0.1.0 (Apache-2.0) n’est pas embarqué dans
l’application. S’il est installé localement, le lanceur
`electron/infisical-mcp-launcher.cjs` lit l’artefact scellé et lance le serveur en stdio
avec `INFISICAL_ENABLED_TOOLS=list-projects,list-folders,list-secrets` et
`INFISICAL_MASK_SECRET_VALUES=true`. La liste blanche de `electron/mcp-policy.cjs` refuse
tout autre outil. Chaque appel passe par `mcp_list_tools` ou `mcp_call_tool` et reste
confirmé par l’utilisateur et audité. Voir `reference/mcp-lecture-seule.md`.

Vérification réelle du 21 décembre 2026 avec la CLI 0.46.3 et `@infisical/mcp` 0.1.0 :
voir la section « Vérification réelle » de `provenance.md` pour les résultats et les
limites (aucun projet Infisical réel ni identité machine disponibles dans l’environnement).

## Synchronisation, import manuel et sécurité

1. Onglet **Revue**, catalogue **Pack Infisical**.
2. Sélectionner les éléments ou tout importer. Le manifeste SHA-256 est vérifié avant
   chaque import et chaque élément est épinglé dans `pack-pins.json` (`pack: infisical`).
3. Chaque import est audité (`infisical_import` ou `infisical_import_blocked`) et aucun
   élément existant n’est écrasé. La source `infisical` est distincte de `evolution`.
4. L’audit d’extension masque les jetons `st.<id>.<secret>`, les en-têtes `Bearer` et les
   variables `INFISICAL_*` dans les journaux, traces, erreurs et contenus importés.

Toujours 62 outils, 12 onglets et 21 scénarios par défaut. Les cinq fichiers protégés de
l’auto-évolution ne sont pas modifiés.
