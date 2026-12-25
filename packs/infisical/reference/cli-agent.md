# Référence CLI et Agent Infisical (non importable)

Cette fiche donne des exemples de travail. Elle n’est jamais importée comme compétence ou
commande et ne contient que des valeurs factices. Ne recopiez pas de valeur réelle dans un
fichier Markdown.

## 1. Vérifier la CLI

```text
infisical --version
infisical secrets-manager --help
infisical secrets-manager secrets export --help
```

Les versions anciennes exposent encore `infisical export --help` et `infisical run --help`.

## 2. Livrer des secrets à un script externe

Commande actuelle recommandée :

```text
infisical secrets-manager run --projectId=<projet> --env=dev --path=/app -- <commande>
```

Ancienne syntaxe toujours valide sur les versions antérieures :

```text
infisical run --env=dev -- <commande>
```

Pour un fichier `.env` temporaire, exporter vers un chemin protégé puis supprimer le fichier
après usage. Ne pas afficher la sortie brute dans un terminal partagé.

```text
infisical secrets-manager secrets export --format=json --projectId=<projet> --env=dev --path=/app --output-file=<fichier-temporaire>
```

Ancienne syntaxe :

```text
infisical export --format=json --env=dev > <fichier-temporaire>
```

Avec la CLI 0.46.3, `secrets-manager secrets export` refuse `--recursive`
(`unknown flag: --recursive`). Pour inclure les sous-dossiers, utiliser
`secrets-manager secrets get` avec `--output=json` et `--recursive` :

```text
infisical secrets-manager secrets get --output=json --projectId=<projet> --env=dev --path=/app --recursive
```

Sans session connectée, la CLI 0.46.3 lance un flux de connexion interactif puis échoue.
Se connecter d’abord avec `infisical login` ou utiliser une identité machine en mode API.

Le format JSON peut être un tableau d’objets `{ "key": "...", "value": "..." }` ou
`{ "secretKey": "...", "secretValue": "..." }` selon la version, ou un objet associatif.
NEXUS-01 accepte ces variantes et ne conserve jamais les valeurs en dehors du pool chiffré.

## 3. Identité machine Universal Auth

Créer une identité machine dédiée dans Infisical, l’ajouter au projet avec un rôle en
lecture seule limité, puis créer une méthode Universal Auth avec un identifiant et un
secret client. Stocker le secret client dans un coffre local ou un stockage chiffré, jamais
dans Git. NEXUS-01 conserve l’identifiant et le secret client dans l’artefact scellé
`infisical.json` (AES-GCM via `artifacts.cjs`), pas dans les réglages.

## 4. Agent YAML (exemple factice)

```yaml
infisical:
  address: https://infisical.example.test
  exit-after-auth: false
  revoke-credentials-on-shutdown: true

auth:
  type: universal-auth
  config:
    clientId: "<identifiant-machine>"
    clientSecret: "<secret-client>"

sinks:
  - type: file
    config:
      path: /etc/app/secrets.env

templates:
  - source: |
      {{- with listSecrets "<projet>" "<environnement>" "/app" }}
      {{- range . }}
      {{ .Key }}={{ .Value }}
      {{- end }}
      {{- end }}
    destination: /etc/app/secrets.env
    config:
      pollingInterval: 60s
```

- Pour un conteneur d’initialisation ou un rendu unique, mettre `exit-after-auth: true` :
  l’Agent s’authentifie, rend les fichiers puis s’arrête.
- Pour un service long, laisser `exit-after-auth: false` et activer la révocation des
  identifiants à l’arrêt (`revoke-credentials-on-shutdown: true`).
- Préférer l’authentification native de la plateforme (Kubernetes, AWS IAM, Azure, GCP)
  quand elle est disponible.
- Le répertoire de destination doit être protégé et exclu des sauvegardes non chiffrées.
- Les secrets dynamiques, les fonctions avancées de l’Agent et certaines options de
  conformité dépendent de l’édition et de la licence Infisical.

## 5. API v4 en mode avancé

Échange de l’identité machine Universal Auth :

```http
POST <adresse-infisical>/api/v1/auth/universal-auth/login
Content-Type: application/json

{ "clientId": "<identifiant-machine>", "clientSecret": "<secret-client>" }
```

La réponse contient un jeton d’accès à durée limitée. Lire les secrets sans exposer le
jeton :

```http
GET <adresse-infisical>/api/v4/secrets?projectId=<projet>&environment=<environnement>&secretPath=<dossier>
Authorization: Bearer <jeton>
```

NEXUS-01 n’affiche que les noms de secrets, les compteurs et les indices masqués ; le jeton
et les valeurs restent en mémoire et les erreurs sont masquées par `security.cjs`.

## 6. Ce que cela ne configure pas

La CLI et l’Agent Infisical livrent des secrets à des scripts ou services externes. Ils ne
configurent pas les fournisseurs de NEXUS-01 : la clé principale, les fournisseurs de
secours et les pools de clés restent lus dans le stockage chiffré et les pools du modèle.
La seule passerelle est la synchronisation manuelle décrite dans la carte Paramètres.
