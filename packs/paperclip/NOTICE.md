# Notice du pack Paperclip adapté

## Source

- Projet : Paperclip
- Dépôt source : https://github.com/paperclipai/paperclip
- Commit analysé : `82eb03f10ebeee8586d28773d235545fff9051c8`
- Licence source : MIT, Copyright (c) 2025 Paperclip AI
- Fichier de licence : `LICENSE`, copié du dépôt source

## Adaptation

Les textes de ce dossier sont des adaptations françaises originales pour
NEXUS-01. Ils reprennent les concepts d’objectifs, rôles, tâches, routines,
budgets, revues, artefacts, évaluations et gouvernance, sans copier le code
source ni les écrans de Paperclip.

## Éléments retirés

Le serveur Node/Express, PostgreSQL/PGlite, Drizzle, Better Auth, l’API cloud,
le SSO, le RBAC, les organisations multiples, le mobile, la facturation, les
adaptateurs d’agents externes, les heartbeats comme démon caché, les plugins
exécutables, les hooks, les scripts, la place de marché, le studio serveur et
la synchronisation GitHub automatique ne sont pas inclus.

## Frontière avec l’auto-évolution

La source `paperclip` est distincte de l’auto-évolution. Le pack n’ajoute
aucun outil, aucun onglet, aucun scénario par défaut et aucun droit
supplémentaire. Les règles de sécurité, les confirmations, le HITL, le
périmètre autorisé et le chiffrement local restent inchangés.

## Audit

La synchronisation automatique au démarrage et l’import manuel écrivent `paperclip_import`. Un manifeste invalide ou une
empreinte altérée écrit `paperclip_import_blocked` et refuse l’import, sauf
réimport explicite avec `allowRepin`. Voir `provenance.md`.
