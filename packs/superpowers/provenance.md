# Provenance du pack Superpowers adapté

- Dépôt source : https://github.com/obra/superpowers
- Auteur source : Jesse Vincent
- Licence source : MIT, Copyright (c) 2025 Jesse Vincent
- Commit utilisé : `522986dabe61efd8bee711a6ffe30df679cf6195`
- Date du relevé : 23 décembre 2026
- Adaptation française : NEXUS-01

Chaque compétence et chaque commande reprend les idées de la méthode source
sans copier les textes anglais ni les éléments d’installation multi-plateforme.
Les noms de fichiers, les titres et les descriptions sont propres au pack
NEXUS-01. Les empreintes SHA-256 sont déclarées dans `manifest.json` et
épinglées localement dans `pack-pins.json` au premier import.

## Mise à jour manuelle

Aucune synchronisation GitHub automatique n’existe. Pour mettre à jour le pack,
un humain remplace les fichiers Markdown, régénère `manifest.json`, puis
réimporte avec l’option `allowRepin` après vérification du diff. Une empreinte
différente sans `allowRepin` refuse l’import et écrit un événement d’audit
`superpowers_import_blocked`.

## Limites de l’adaptation

Le pack ne contient ni outil de sous-agent, ni serveur de navigateur, ni hook
de session, ni télémétrie, ni script exécutable. Les commandes sont des
procédures Markdown : elles ne donnent aucun droit supplémentaire et passent
toujours par les confirmations, le périmètre autorisé et les règles de sécurité
de NEXUS-01.
