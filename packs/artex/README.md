# Pack ARTEX adapté

Ce pack reprend des concepts de sécurité d’ARTEX (projet BaaRai, licence
AGPL-3.0, commit `b2431c18ea98e10cb47f14b6d710770a74744ec1`) et les adapte en
français à NEXUS-01. Aucun code source n’est copié : les textes sont originaux.

## Contenu

- 10 compétences : méthode, périmètre et autorisation, carte locale des actifs
  et preuves, faits et preuves, vérification contradictoire, revue de code
  défensive, garde-fous et coûts, contenu non fiable, amélioration mesurée,
  leçons et lacunes.
- 5 commandes : `/artex-perimetre`, `/artex-preuves`, `/artex-revue`,
  `/artex-code` et `/artex-lecons`.

## Rôle

Le pack aide à cadrer une revue de sécurité autorisée, organiser les actifs et
leurs preuves, séparer observation et hypothèse, chercher à réfuter un constat,
revoir du code local sans attaque, réutiliser les garde-fous existants, traiter
le contenu non fiable et mesurer une amélioration avant adoption.

## Ce qui est retiré d’ARTEX

Le serveur Go, l’interface Next.js, PostgreSQL, Docker, les workers et le
planner autonome, les scanners réseau et fuzz, le proxy d’interception, les
extensions navigateur, la capture et la réécriture de trafic, l’outillage Kali,
Ghidra, JEPA, Android, les scripts de contournement ou d’exploitation, les
charges utiles, l’exécution de PoC, les boucles de fond comme Dreamer, les
notifications, la télémétrie, les sandboxes, les MCP, les plugins et les hooks
sont retirés. Le pack est du Markdown seul.

## Import et auto-évolution

Le pack local est synchronisé automatiquement au démarrage de NEXUS-01.
L’import manuel reste disponible dans **Agent → Revue** pour réimporter ou
réparer un élément, audité (`artex_import` et `artex_import_blocked`), avec
manifeste SHA-256 et épingles, sans jamais écraser une entrée existante. Si
deux packs ont le même nom, le premier garde son nom et le second reçoit un
alias suffixé par sa source ; si le nom est déjà pris par l’auto-évolution,
l’entrée existante est conservée et le pack reçoit un alias suffixé par sa
source. Les deux versions restent lisibles. La source `artex` est distincte de
l’auto-évolution. Les compétences et commandes de l’auto-évolution ne sont pas
modifiées. Toujours 62 outils,
12 onglets et 21 scénarios par défaut. Aucun outil, onglet, scénario ou droit
nouveau.

## Licence

AGPL-3.0. Voir `LICENSE`, `NOTICE.md` et `provenance.md`.
