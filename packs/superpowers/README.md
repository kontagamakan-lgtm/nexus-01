# Pack Superpowers adapté

Ce pack reprend la méthode Superpowers de Jesse Vincent (MIT, commit
`522986dabe61efd8bee711a6ffe30df679cf6195`) et l’adapte en français à
NEXUS-01.

## Contenu

- 15 compétences Markdown : méthode, brainstorming, rédaction de plan,
  exécution de plan, isolation de branche, développement par tâches, TDD,
  demande et réception de revue, fin de branche, débogage systématique,
  vérification avant fin, agents parallèles, rédaction de compétences et
  diagnostic de la méthode.
- 6 commandes Markdown : `/superpowers-brainstorm`, `/superpowers-plan`,
  `/superpowers-tdd`, `/superpowers-debug`, `/superpowers-review` et
  `/superpowers-verifier`.

## Rôle

Le pack aide l’agent à choisir une procédure avant de coder. Il sépare le
cadrage, le plan, l’exécution tâche par tâche, le cycle rouge-vert-refactor,
le débogage par cause racine et la vérification par preuves. Les commandes
sont des procédures de travail : elles ne donnent aucun droit et ne
contournent ni les confirmations ni le périmètre autorisé.

## Ce qui est retiré du dépôt source

Les greffons multi-plateformes, les hooks de session, l’injection automatique
de consignes anglaises, la télémétrie, le logo Prime Radiant, le compagnon
visuel avec serveur et navigateur, les outils de sous-agents externes, les
scripts, les tests et les commandes automatiques de git ou de pull request
sont retirés. Le pack ne contient que du Markdown.

## Import et auto-évolution

L’import est manuel dans l’onglet Revue. Chaque élément est audité avant
import, épinglé par SHA-256 et jamais écrasé. La source `superpowers` reste
distincte de l’auto-évolution. Aucune synchronisation GitHub automatique
n’existe. Les fichiers protégés de l’auto-évolution ne sont pas modifiés.

Toujours 62 outils, 12 onglets et 21 scénarios par défaut. Aucun outil agent,
aucun onglet et aucun scénario ne sont ajoutés. L’auto-évolution reste
inchangée.

## Audit

Les événements `superpowers_import` et `superpowers_import_blocked` sont
journalisés. Une empreinte modifiée refuse l’import sauf réimport explicite
avec `allowRepin`. Les descriptions sont bornées et les fichiers restent sous
la limite du budget de lecture des compétences et des commandes.

## Licence

MIT, Copyright (c) 2025 Jesse Vincent. Voir `LICENSE`, `NOTICE.md` et
`provenance.md`.
