# Pack OpenSEO adapté

Ce pack reprend des concepts SEO d’OpenSEO (MIT, Copyright (c) 2026 Ben
Senescu, commit `0c8af8d291f42416aa86535eaf107b08538eaae0`) et les adapte en
français à NEXUS-01.

## Contenu

- 10 compétences Markdown : méthode, projet SEO, recherche de mots-clés,
  intentions et pages, audit de page, audit technique, contenu et confiance,
  visibilité IA, concurrents et lacunes, liens et autorité.
- 5 commandes Markdown : `/openseo-projet`, `/openseo-mots-cles`,
  `/openseo-audit`, `/openseo-visibilite` et `/openseo-rapport`.

## Rôle

Le pack aide à cadrer un site et son marché, proposer des requêtes sans
inventer de volumes, relier les intentions aux pages, auditer une page et les
bases techniques observables, améliorer le contenu, préparer une analyse de
visibilité IA et comparer la concurrence avec des preuves locales. Il
réutilise les outils existants : recherche et lecture de pages publiques,
navigateur, documents, mémoire projet, cerveau Obsidian, Propositions,
confirmations, HITL et audit.

Les commandes sont des procédures de travail : elles ne donnent aucun droit
et ne contournent ni les confirmations ni le périmètre autorisé.

## Ce qui est retiré du dépôt source

Le serveur et l’hébergement Cloudflare/EveryApp, les comptes et invitations,
la base de données, les paiements, le service hébergé, le MCP OpenSEO, les
outils MCP, les connecteurs Search Console/Google Analytics, le crawler
automatique, les files de travaux, les notifications par e-mail, les exports
et rapports HTML serveur, les scripts et plugins exécutables, les API
DataForSEO et les données payantes sont retirés. Le pack ne contient que du
Markdown.

## Import et auto-évolution

Le pack local est synchronisé automatiquement au démarrage de NEXUS-01.
L’import manuel reste disponible dans l’onglet Revue pour réimporter ou
réparer un élément ; chaque élément est audité avant import, épinglé par
SHA-256 et jamais écrasé. Si deux packs ont le même nom, le premier garde son
nom et le second reçoit un alias suffixé par sa source ; si le nom est déjà
pris par l’auto-évolution, l’entrée existante est conservée et le pack reçoit
un alias suffixé par sa source. Les deux versions restent lisibles. La source
`open-seo` reste distincte de l’auto-évolution.
Aucune synchronisation GitHub automatique n’existe. Les fichiers protégés de
l’auto-évolution ne sont pas modifiés.

Toujours 62 outils, 12 onglets et 21 scénarios par défaut. Aucun outil agent,
aucun onglet et aucun scénario ne sont ajoutés. L’auto-évolution reste
inchangée.

## Audit

Les événements `openseo_import` et `openseo_import_blocked` sont journalisés.
Une empreinte modifiée refuse l’import sauf réimport explicite avec
`allowRepin`. Les descriptions sont bornées et les fichiers restent sous la
limite du budget de lecture des compétences et des commandes.

## Licence

MIT, Copyright (c) 2026 Ben Senescu. Voir `LICENSE`, `NOTICE.md` et
`provenance.md`.
