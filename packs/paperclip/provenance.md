# Provenance du pack Paperclip

- Dépôt source : https://github.com/paperclipai/paperclip
- Commit analysé : `82eb03f10ebeee8586d28773d235545fff9051c8`
- Date du commit source : 23 décembre 2026
- Licence : MIT, Copyright (c) 2025 Paperclip AI
- Fichier de licence copié : `LICENSE`
- Adaptation : textes français originaux pour NEXUS-01, Markdown seul.

## Éléments repris comme concepts

Objectifs et alignement, organigramme et rôles, tâches avec responsable
unique, heartbeats et routines, budgets et coûts, revues et approbations,
artefacts et mémoire, compétences et évaluations, gouvernance et limites
locales.

## Éléments retirés

Infrastructure serveur et base de données, authentification et RBAC,
multi-organisations, cloud, mobile, facturation, adaptateurs d’agents
externes, démon de heartbeat, plugins et hooks exécutables, scripts,
télémétrie, place de marché, studio serveur et synchronisation automatique.

## Mise à jour

Aucune mise à jour automatique n’existe. Pour mettre à jour le pack, un humain
remplace les fichiers Markdown, régénère `manifest.json`, puis réimporte avec
l’option `allowRepin` après vérification du diff. Une empreinte différente
sans `allowRepin` refuse l’import et écrit un événement d’audit
`paperclip_import_blocked`.

## Limites

Le pack ne contient ni outil de sous-agent, ni serveur, ni hook de session, ni
télémétrie, ni script exécutable. Les commandes sont des procédures Markdown :
elles ne donnent aucun droit supplémentaire et passent toujours par les
confirmations, le périmètre autorisé et les règles de sécurité de NEXUS-01.
