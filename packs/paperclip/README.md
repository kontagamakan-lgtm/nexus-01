# Pack Paperclip adapté

Ce pack reprend des concepts d’organisation d’agents de Paperclip (MIT,
Copyright (c) 2025 Paperclip AI, commit
`82eb03f10ebeee8586d28773d235545fff9051c8`) et les adapte en français à
NEXUS-01.

## Contenu

- 10 compétences Markdown : méthode, objectifs et alignement, organigramme,
  tâches et charge, heartbeats et routines, budget et coûts, revue et
  approbations, artefacts et mémoire, compétences et évaluations, gouvernance
  et limites.
- 5 commandes Markdown : `/paperclip-objectif`, `/paperclip-organigramme`,
  `/paperclip-tache`, `/paperclip-heartbeat` et `/paperclip-revue`.

## Rôle

Le pack aide à structurer le travail comme une petite équipe : objectif,
rôles, tâches courtes avec responsable unique, routines explicites, limites de
budget, preuves et revue humaine. Il réutilise les fonctions locales déjà
présentes dans NEXUS-01 : Chat, Agent, Propositions, Planification, Routines,
budget, traces, Évaluations, Instincts, documents, mémoire projet, cerveau
Obsidian, confirmations, HITL et audit.

Les commandes sont des procédures de travail : elles ne donnent aucun droit et
ne contournent ni les confirmations ni le périmètre autorisé.

## Ce qui est retiré du dépôt source

Le serveur Node/Express, PostgreSQL ou PGlite, Drizzle, Better Auth, les clés
API serveur, le SSO et le RBAC, les organisations multiples, le cloud, le
mobile, la facturation, les adaptateurs d’agents externes, les heartbeats
comme démon caché, la place de marché, le studio de compétences serveur, les
records base de données, les plugins exécutables, les hooks et la
synchronisation GitHub automatique sont retirés. Le pack ne contient que du
Markdown.

## Import et auto-évolution

Le pack local est synchronisé automatiquement au démarrage de NEXUS-01.
L’import manuel reste disponible dans l’onglet Revue pour réimporter ou
réparer un élément ; chaque élément est audité avant import, épinglé par
SHA-256 et jamais écrasé. Si deux packs ont le même nom, le premier garde son
nom et le second reçoit un alias suffixé par sa source ; si le nom est déjà
pris par l’auto-évolution, l’entrée existante est conservée et le pack reçoit
un alias suffixé par sa source. Les deux versions restent lisibles. La source
`paperclip` reste distincte de l’auto-évolution.
Aucune synchronisation GitHub automatique n’existe. Les fichiers protégés de
l’auto-évolution ne sont pas modifiés.

Toujours 62 outils, 12 onglets et 21 scénarios par défaut. Aucun outil agent,
aucun onglet et aucun scénario ne sont ajoutés. L’auto-évolution reste
inchangée.

## Audit

Les événements `paperclip_import` et `paperclip_import_blocked` sont
journalisés. Une empreinte modifiée refuse l’import sauf réimport explicite
avec `allowRepin`. Les descriptions sont bornées et les fichiers restent sous
la limite du budget de lecture des compétences et des commandes.

## Licence

MIT, Copyright (c) 2025 Paperclip AI. Voir `LICENSE`, `NOTICE.md` et
`provenance.md`.
