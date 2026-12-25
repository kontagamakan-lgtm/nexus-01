# Notice — Pack Freefall

Adaptation française originale pour NEXUS-01 des méthodes et garde-fous
Freefall, dépôt `walidboulanouar/freefall`
(https://github.com/walidboulanouar/freefall), version 0.3.0, commit
`67d3757`, Copyright (c) 2026 Freefall contributors, licence MIT.

Le texte de la licence MIT d’origine est reproduit dans `LICENSE`. Les fiches
sont rédigées en français pour NEXUS-01 à partir des principes publics du dépôt
Freefall : dry-run d’abord, mode Background, confirmations humaines, double
Échap, protection des secrets, méfiance envers les injections, routines
plafonnées à 40 étapes et sans valeur brute, détecteur local de risque, garde
de flux SSE, chronométrage multi-phases, métadonnées de modèles en lecture
seule et dictée locale. Elles ne constituent pas une copie littérale des
fichiers anglais.

Le pack contient seulement trois compétences et deux commandes Markdown. Il
n’embarque aucun script, aucun asset, aucun hook, aucun serveur MCP, aucun
runtime Python, Swift ou Rust, aucun modèle et aucun outil agent. Il ne modifie
pas l’auto-évolution. Le pack local est synchronisé automatiquement au
démarrage de NEXUS-01 et l’import manuel reste disponible, sans synchronisation GitHub
automatique, avec manifeste SHA-256, épingles locales et source `freefall`
distincte de l’auto-évolution.

Freefall côté poste reste un logiciel externe installé séparément (Windows
preview, MSI non signé) ; NEXUS-01 ne le télécharge ni ne l’embarque.
