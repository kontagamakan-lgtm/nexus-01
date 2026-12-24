# Notice du pack OpenSEO adapté

## Source

- Projet : OpenSEO
- Dépôt source : https://github.com/every-app/open-seo
- Commit analysé : `0c8af8d291f42416aa86535eaf107b08538eaae0` (version v0.1.37)
- Licence source : MIT, Copyright (c) 2026 Ben Senescu
- Fichier de licence : `LICENSE`, copié du dépôt source

## Adaptation

Les textes de ce dossier sont des adaptations françaises originales pour
NEXUS-01. Ils reprennent les concepts de projet SEO, recherche de mots-clés,
regroupement par intention, audit de page, audit technique, contenu, visibilité
IA, analyse concurrentielle et prospection de liens, sans copier le code
source ni les écrans d’OpenSEO.

## Éléments retirés

L’application serveur et Cloudflare, les comptes, invitations, bases de
données, paiements, service hébergé, MCP OpenSEO, API DataForSEO, données
payantes, connecteurs externes, crawler automatique, files de travaux,
notifications, exports serveur, scripts et plugins sont retirés.

## Frontière avec l’auto-évolution

La source `open-seo` est distincte de l’auto-évolution. Le pack n’ajoute
aucun outil, aucun onglet, aucun scénario par défaut et aucun droit
supplémentaire. Les règles de sécurité, les confirmations, le HITL, le
périmètre autorisé et le chiffrement local restent inchangés.

## Audit

La synchronisation automatique au démarrage et l’import manuel écrivent `openseo_import`. Un manifeste invalide ou une empreinte
altérée écrit `openseo_import_blocked` et refuse l’import, sauf réimport
explicite avec `allowRepin`. Voir `provenance.md`.
