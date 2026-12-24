# Provenance du pack Umami

- Dépôt source : https://github.com/umami-software/umami
- Commit analysé : `71b7be542490e6b7b342e4cf6873af592fbc1833`
- Date du commit source : 2 décembre 2026
- Version source : 3.5.1
- Licence : MIT, Copyright (c) 2022 Umami Software, Inc.
- Fichier de licence copié : `LICENSE`
- Adaptation : textes français originaux pour NEXUS-01, Markdown seul.

## Éléments repris comme concepts

Mesure d’audience sans cookies, respect de la vie privée, pseudonymisation et
filtrage avant agrégation, événements et propriétés, trafic, sources, UTM et
référents, sessions et parcours, objectifs et entonnoirs, rétention et
cohortes, attribution premier clic et dernier clic, revenus, Web Vitals,
erreurs sans secrets, tableaux de bord et gouvernance.

## Éléments retirés

Toute l’infrastructure et la collecte d’Umami : serveur web, bases de données,
files et caches, conteneurs, routes API, cloud, MCP et client API, tracker
navigateur, stockage local de session, enregistreur de replays, heatmaps de
collecte, authentification, second facteur, équipes, clés d’API, liens courts,
pixels, partage public, notifications, e-mails, télémétrie, imports et exports
serveur, scripts et dépendances exécutables.

## Mise à jour

Aucune mise à jour automatique n’existe. Pour mettre à jour le pack, un humain
remplace les fichiers Markdown, régénère `manifest.json`, vérifie le diff, puis
réimporte avec l’option `allowRepin`. Une empreinte différente sans `allowRepin`
refuse l’import et écrit un événement d’audit `umami_import_blocked`.

## Limites

Le pack ne contient ni outil de sous-agent, ni serveur, ni collecteur, ni
traceur, ni hook de session, ni télémétrie, ni script exécutable. Il ne remplace
pas un outil d’analytique : il aide à concevoir et interpréter des mesures à
partir de données fournies ou déclarées, sans collecter de données personnelles.
