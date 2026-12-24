# Notice du pack Umami adapté

## Source

- Projet : Umami
- Dépôt source : https://github.com/umami-software/umami
- Commit analysé : `71b7be542490e6b7b342e4cf6873af592fbc1833` (version 3.5.1)
- Licence source : MIT, Copyright (c) 2022 Umami Software, Inc.
- Fichier de licence : `LICENSE`, copié du dépôt source
- Adaptation : textes français originaux pour NEXUS-01, sans copie de code

## Concepts retenus

Mesure sans cookies, respect des signaux de vie privée, pseudonymisation par
sel rotatif, filtrage des domaines et des données sensibles, événements
personnalisés et propriétés bornées, pages vues, visiteurs et visites, sources,
référents et UTM, sessions et parcours, objectifs et entonnoirs, rétention et
cohortes, attribution premier clic et dernier clic, revenus et ARPU, Web Vitals,
erreurs sans secrets, tableaux de bord, annotations, filtres et gouvernance des
accès.

## Éléments retirés

Serveur Next.js, PostgreSQL, ClickHouse, Kafka, Redis, Prisma, Docker, cloud,
API serveur, paquets MCP et client API, tracker JavaScript navigateur, stockage
local de session du tracker, recorder rrweb, replays, heatmaps de collecte,
clés d’API, second facteur, équipes et rôles serveur, liens courts, pixels de
suivi, partage public serveur, imports et exports serveur, notifications,
e-mails, télémétrie et scripts exécutables.

## Frontière avec l’auto-évolution

La source `umami` est distincte de l’auto-évolution. Le pack n’ajoute aucun
outil, aucun onglet, aucun scénario par défaut et aucun droit supplémentaire.
Les règles de sécurité, les confirmations, le HITL, le périmètre autorisé et le
chiffrement local restent inchangés. Les méthodes ne collectent aucune donnée
et n’activent aucun suivi.

## Audit

La synchronisation automatique au démarrage et l’import manuel écrivent `umami_import`. Un manifeste invalide ou une empreinte
altérée écrit `umami_import_blocked` et refuse l’import, sauf réimport
explicite avec `allowRepin`. Voir `provenance.md`.
