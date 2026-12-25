# Notice du pack API publiques

Ce pack adapte le catalogue `public-apis` (https://github.com/public-apis/public-apis),
Copyright (c) 2022 public-apis, distribué sous licence MIT.

Snapshot du README source : 21 décembre 2026. Le README source recense 51 catégories,
2 788 API et 1 315 API sans clé et en HTTPS ; 105 serveurs MCP listés à part ont été
écartés. Aucune synchronisation automatique avec GitHub n’est prévue.

## Adaptations

- Sélection de 74 API respectant Auth=No et HTTPS=Yes dans la source, après test
  `web_fetch` du 21 décembre 2026 : 13 API en échec ou non exploitables retirées,
  19 API auparavant bloquées par `robots.txt` remises après suppression de ce contrôle, et
  DuckDuckGo Instant Answer exploitée après autorisation du type `application/x-javascript`
  pour un JSON valide.
  Répartition : développement et données (23), science et société (24), vie quotidienne (27).
- Descriptions réécrites en français, colonnes nom, lien vers la documentation, description,
  Auth, HTTPS, CORS et remarque.
- Deux méthodes originales rédigées pour NEXUS-01 : `methode-api-publique` et
  `consommer-api-publique`.
- Deux commandes originales : `/api-publique` et `/verifier-api`.
- Manifeste déterministe et épingles SHA-256 dans `pack-pins.json` après synchronisation automatique au démarrage ou import manuel.

## Éléments écartés

- API demandant une clé, un jeton, OAuth ou un compte.
- API en HTTP simple.
- Serveurs MCP et listes annexes du dépôt source.
- Scripts, workflows GitHub, assets, logos et automatisations de synchronisation.

## Licence et limites

La licence MIT ci-jointe couvre le catalogue source et ses adaptations textuelles. Les API
référencées restent soumises à leurs propres conditions d’utilisation, quotas, licences de
données et règles d’attribution. Le pack ne contient aucun secret et ne donne aucun droit
supplémentaire aux outils de NEXUS-01 : `web_fetch` reste limité à GET, HTTPS public, sans
en-tête personnalisé, sans POST et sans clé.
