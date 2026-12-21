# Dépannage MCP Infisical en lecture seule (non importable)

Cette fiche décrit le serveur MCP officiel `@infisical/mcp` version 0.1.0, licence
Apache-2.0. Le paquet n’est pas embarqué dans NEXUS-01 : à installer séparément
uniquement si le besoin de dépannage en lecture seule est réel.

## Principe

- Serveur stdio officiel `@infisical/mcp` 0.1.0.
- Outils autorisés uniquement : `list-projects`, `list-folders`, `list-secrets`.
- Masquage des valeurs imposé : `INFISICAL_MASK_SECRET_VALUES=true`.
- Liste blanche imposée par `electron/mcp-policy.cjs` et par le lanceur : même si la
  configuration MCP demande un autre outil ou une autre liste, il est refusé.
- Le lanceur `electron/infisical-mcp-launcher.cjs` lit l’artefact scellé `infisical.json`
  (identité machine, adresse, dossier de données) sans jamais mettre de secret dans
  `mcpServers`.
- Chaque appel passe par les outils existants `mcp_list_tools` et `mcp_call_tool` : il
  reste confirmé par l’utilisateur et audité. Le transport MCP central n’est pas modifié.
- L’agent ne reçoit jamais la valeur d’un secret : seulement les projets, dossiers et noms.

## Exemple de configuration dans McpPanel

Le modèle **Infisical (lecture seule, masqué)** de `McpPanel` insère :

```json
[
  {
    "name": "infisical",
    "command": "electron/infisical-mcp-launcher.cjs",
    "args": ["--data-dir", "<dossier-de-donnees-NEXUS>"],
    "enabled": true,
    "allowedTools": ["list-projects", "list-folders", "list-secrets"]
  }
]
```

Le dossier de données est le dossier `userData` de NEXUS-01 (sous Windows, le dossier
`NEXUS-01` ou `nexus-01` dans `%APPDATA%`). Le lanceur accepte aussi la variable
d’environnement `NEXUS_DATA_DIR` et sait retrouver le dossier par défaut.

## Installation séparée

```text
npm install --global @infisical/mcp@0.1.0
```

ou installation locale dans un dossier dédié puis ajout du chemin au lanceur. Le lanceur
refuse une version différente de 0.1.0 et signale clairement un paquet absent.

## Variables imposées par le lanceur

```text
INFISICAL_ENABLED_TOOLS=list-projects,list-folders,list-secrets
INFISICAL_MASK_SECRET_VALUES=true
INFISICAL_HOST_URL=<adresse-infisical>
INFISICAL_UNIVERSAL_AUTH_CLIENT_ID=<identifiant-machine>
INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET=<secret-client>
```

Ces valeurs ne sont jamais écrites dans `settings`, `providers`, `apiKey` ou
`mcpServers` ; elles proviennent de l’artefact scellé et existent uniquement dans
l’environnement du processus enfant.

## Dépannage

- **Paquet absent ou version incorrecte** : installer `@infisical/mcp@0.1.0` ou désactiver
  le serveur. Aucun secret n’est nécessaire pour ce diagnostic.
- **Artefact absent ou identité incomplète** : enregistrer la configuration Infisical dans
  Paramètres puis relancer le serveur.
- **Outil refusé** : c’est le comportement attendu pour tout outil hors liste blanche ;
  ne pas élargir la liste.
- **Valeurs visibles** : arrêter le serveur, vérifier que le lanceur est bien utilisé et
  que la version du paquet est 0.1.0 ; signaler l’incident sans recopier de valeur.
- **Échec d’authentification** : vérifier l’identité machine, le projet et la permission
  de lecture ; les erreurs sont masquées avant journalisation.
- **Artefact scellé illisible** : le chiffrement `safeStorage` de Windows est lié au
  dossier de données NEXUS-01 (fichier `Local State`). Utiliser le bon dossier avec
  `--data-dir` ou `NEXUS_DATA_DIR` ; ne pas déplacer `infisical.json` seul vers un autre
  dossier.
- **Version réelle testée** : la CLI 0.46.3 et le paquet `@infisical/mcp` 0.1.0 ont été
  vérifiés le 21 décembre 2026 ; le détail et les limites sont dans `provenance.md`.
