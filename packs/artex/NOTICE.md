# Notice du pack ARTEX adapté

## Source

- Projet : ARTEX
- Dépôt source : https://github.com/baarai/artex
- Commit analysé : `b2431c18ea98e10cb47f14b6d710770a74744ec1`
- Licence source : GNU AGPL-3.0, fichier `LICENSE` copié du dépôt source
- Adaptation : textes français originaux pour NEXUS-01, sans copie de code

## Concepts retenus

Périmètre et autorisation, séparation des faits et des constats, preuves liées
à un actif, vérification contradictoire, revue de code défensive, approbations
et budgets, contenu non fiable, amélioration mesurée et leçons conditionnées
par une preuve.

## Éléments retirés

Serveur, interface web, base de données, conteneurs, planner et workers
autonomes, scanners, proxy d’interception, extensions navigateur, capture de
trafic, outils d’attaque ou d’évasion, charges utiles, exécution de PoC,
traitements de fond, notifications, télémétrie, sandboxes, MCP, scripts,
plugins et hooks.

## Frontière avec l’auto-évolution

La source `artex` est distincte de l’auto-évolution. Les commandes et les
compétences sont des procédures Markdown sans droit supplémentaire. Elles ne
modifient pas `evolution.json`, les seuils, les règles de sécurité ni les
compétences adoptées. Une leçon reste candidate jusqu’à validation humaine.

## Audit

La synchronisation automatique au démarrage et l’import manuel écrivent `artex_import`. Un manifeste invalide ou une empreinte
altérée écrit `artex_import_blocked` et refuse l’import, sauf réimport explicite
avec `allowRepin`. Voir `provenance.md`.
