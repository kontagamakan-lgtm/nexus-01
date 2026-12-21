# Provenance du pack API publiques

- Source : dépôt public-apis, https://github.com/public-apis/public-apis (README et liste MIT).
- Date du snapshot : 21 décembre 2026.
- Licence source : MIT, Copyright (c) 2022 public-apis (voir `LICENSE`).
- Chiffres du snapshot : 51 catégories, 2 788 API, 1 315 API avec Auth=No et HTTPS=Yes, 105 serveurs MCP listés à part et exclus.
- Critères de sélection : Auth=No et HTTPS=Yes dans la source ; documentation accessible ; utilité pour le développement et les données, les sciences et la société, ou la vie quotidienne ; diversité des catégories ; absence de secret dans les exemples.
- Adaptation : descriptions réécrites en français, colonnes nom, lien vers la documentation, description, Auth, HTTPS, CORS et remarque ; ajout de deux méthodes et de deux commandes originales pour NEXUS-01.
- Volume retenu : 87 API dans trois fiches d’annuaire (26 développement et données, 29 science et société, 32 vie quotidienne).
- Vérification web_fetch du 21 décembre 2026 : 32 endpoints testés (GET, HTTPS, sans clé, sans en-tête, robots.txt actif) ; 16 réponses exploitables et 16 en échec ou non exploitables. Limites reportées : 13 API bloquées par robots.txt, REST Countries v3.1 dépréciée à migrer vers la v5, Semantic Scholar HTTP 429 sans clé, OpenAlex budget gratuit mutualisé de 0,10 $ par jour et par IP. Détail dans `verification-2026-12-21.md` ; UK Carbon Intensity a aussi renvoyé un HTTP 500 ponctuel, non reporté dans la fiche.
- Éléments exclus : API avec clé, jeton, OAuth ou compte, API en HTTP simple, serveurs MCP, scripts, workflows et assets du dépôt source.
- Mise à jour : manuelle uniquement, sans synchronisation GitHub automatique ; version 1.1.0 du 21 décembre 2026. Toute modification des fiches est détectée par le manifeste et les épingles SHA-256.
- Limites : la licence MIT du catalogue ne couvre pas les données de chaque API ; les colonnes CORS, quotas et remarques sont indicatives et doivent être vérifiées dans la documentation officielle avant usage.
