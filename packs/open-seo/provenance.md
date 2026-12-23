# Provenance du pack OpenSEO

- Dépôt source : https://github.com/every-app/open-seo
- Commit analysé : `0c8af8d291f42416aa86535eaf107b08538eaae0`
- Date du commit source : 21 décembre 2026
- Version source : v0.1.37
- Licence : MIT, Copyright (c) 2026 Ben Senescu
- Fichier de licence copié : `LICENSE`
- Adaptation : textes français originaux pour NEXUS-01, Markdown seul.

## Éléments repris comme concepts

Projet et contexte SEO, recherche de mots-clés, regroupement par intention,
audit on-page, audit technique, contenu et signaux de confiance, visibilité
dans les réponses IA, analyse concurrentielle, prospection de liens propres
et rapport priorisé.

## Éléments retirés

Infrastructure serveur, hébergement cloud, comptes, invitations, bases de
données, paiements, API DataForSEO, MCP et outils MCP, crawler automatique,
files de travaux, notifications, exports serveur, scripts et plugins.

## Mise à jour

Aucune mise à jour automatique n’existe. Pour mettre à jour le pack, un humain
remplace les fichiers Markdown, régénère `manifest.json`, puis réimporte avec
l’option `allowRepin` après vérification du diff. Une empreinte différente
sans `allowRepin` refuse l’import et écrit un événement d’audit
`openseo_import_blocked`.

## Limites

Le pack ne contient ni outil de sous-agent, ni serveur, ni hook de session, ni
télémétrie, ni script exécutable. Les commandes sont des procédures Markdown :
elles ne donnent aucun droit supplémentaire et passent toujours par les
confirmations, le périmètre autorisé et les règles de sécurité de NEXUS-01.
