# Pack Umami adapté

Ce pack reprend des méthodes d’analyse d’audience d’Umami
(`github.com/umami-software/umami`, version `3.5.1`, commit
`71b7be542490e6b7b342e4cf6873af592fbc1833`, Copyright (c) 2022 Umami
Software, Inc., licence MIT) et les adapte en français à NEXUS-01. Aucun code
source n’est copié ni exécuté : les textes sont originaux.

## Contenu

- 10 compétences : méthode, mesure sans cookies, événements et propriétés,
  trafic et sources, parcours et sessions, entonnoirs et objectifs, rétention et
  cohortes, attribution et valeur, Web Vitals et qualité, tableaux de bord et
  gouvernance.
- 5 commandes : `/umami-plan`, `/umami-audit`, `/umami-entonnoir`,
  `/umami-parcours` et `/umami-rapport`.

## Rôle

Le pack aide à concevoir un plan de mesure respectueuse de la vie privée,
définir des événements sans données personnelles, normaliser les sources et
campagnes UTM, lire des sessions et des parcours, cadrer objectifs et
entonnoirs, interpréter rétention, attribution et revenus, analyser Web Vitals
et erreurs sans secrets, puis présenter et gouverner les tableaux de bord. Il
travaille uniquement sur des données fournies ou déjà présentes dans le dossier
autorisé. Aucun outil agent supplémentaire n’est ajouté.

## Ce qui est retiré d’Umami

Le serveur Next.js, PostgreSQL, ClickHouse, Kafka, Redis, Prisma, Docker, les
routes API et le cloud Umami sont retirés. Le tracker JavaScript navigateur,
son stockage local de session, le recorder rrweb, les replays et les heatmaps
de collecte sont retirés. Les paquets MCP et client API, les clés d’API, le
second facteur, les équipes et rôles serveur, les liens courts, les pixels de
suivi, le partage public serveur, les imports et exports serveur, les
notifications, les e-mails, la télémétrie et les scripts exécutables sont aussi
retirés. Le pack est du Markdown seul.

## Import et auto-évolution

Le pack local est synchronisé automatiquement au démarrage de NEXUS-01.
L’import manuel reste disponible dans **Agent → Revue** pour réimporter ou
réparer un élément, audité (`umami_import` et `umami_import_blocked`), avec
manifeste SHA-256 et épingles, sans jamais écraser une entrée existante. Si
deux packs ont le même nom, le premier garde son nom et le second reçoit un
alias suffixé par sa source ; si le nom est déjà pris par l’auto-évolution,
l’entrée existante est conservée et le pack reçoit un alias suffixé par sa
source. Les deux versions restent lisibles. La source `umami` est distincte de
l’auto-évolution. Les compétences et commandes de l’auto-évolution ne sont pas
modifiées. Toujours 62 outils, 12 onglets et 21 scénarios par défaut. Aucun
outil, onglet, scénario ou droit nouveau.
Aucune synchronisation GitHub automatique n’existe.

## Licence

MIT, Copyright (c) 2022 Umami Software, Inc. Voir `LICENSE`, `NOTICE.md` et
`provenance.md`.
