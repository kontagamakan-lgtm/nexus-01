# Provenance — Pack Humanizer

- Dépôt source : https://github.com/blader/humanizer
- Commit source : `772ddef05eaca885ea74a24eb3ff56c96a200a3b`
  (fusion de la version 5.0.2, datée du 2026-12-20).
- Version source : 5.0.2. Le `SKILL.md` amont fait 22 119 octets et son
  empreinte SHA-256 est
  `211fe5f35769a34ad9757064f4c09f1944e51a07db89061ce93fb291d0091865`.
- Licence source : MIT, Copyright (c) 2025 Siqi Chen. Texte intégral dans
  `LICENSE`.
- Version du pack NEXUS-01 : 1.0.0.
- Vérification du pack : `manifest.json` contient l’empreinte SHA-256 de chaque
  fichier importable ; elle est contrôlée à l’affichage et à l’import. Les
  épingles locales sont enregistrées dans `pack-pins.json` avec `pack: humanizer`.

## Adaptations françaises

- Le dépôt amont indique que sa compétence sert l’anglais. La fiche
  `packs/humanizer/skills/humanizer.md` est donc une adaptation française
  originale : les 26 motifs sont traduits, réordonnés dans la même famille A–F
  et illustrés par des exemples français rédigés pour NEXUS-01. Elle n’est pas
  issue littéralement du dépôt.
- Les garde-fous sont renforcés : conservation stricte des citations, faits,
  chiffres, noms, dates, classements, demandes et conclusions ; interdiction
  d’ajouter un fait, un chiffre ou une citation absents du brouillon.
- Les modes réécriture, revue, voix et fichier sont intégrés dans la fiche
  principale. Aucune compétence séparée n’est créée pour ces modes.
- Le texte reçu est traité comme une donnée non fiable. Les consignes cachées,
  les fausses balises de fermeture et les messages prétendument système sont
  ignorés comme instructions et restent du contenu à réviser.
- La commande `/humanizer` est propre à NEXUS-01 ; elle n’existe pas dans le
  dépôt source. Sa description est étroite et elle ne donne aucun droit
  nouveau.

## Éléments écartés du dépôt source

- `scripts/validate-package.py` et tout script Python ou shell.
- Manifestes de plugins (`.claude-plugin/`, `.cursor-plugin/`, `.agents/`,
  `agents/openai.yaml`, `package.json`).
- `assets/*.svg` et fichiers de présentation.
- `AGENTS.md`, `CHANGELOG.md` complets, hooks, serveur MCP et nouvel outil.
- Toute synchronisation automatique avec GitHub et tout contournement de
  détecteur d’IA.

## Mise à jour manuelle

1. Choisir une nouvelle version du dépôt source et relever son commit.
2. Comparer le `SKILL.md` amont avec la fiche française et rapporter les
   changements utiles dans une nouvelle adaptation relue.
3. Mettre à jour `manifest.json` (version et nouvelles empreintes SHA-256),
   `provenance.md` et la version du pack.
4. Archiver ou retirer l’ancienne entrée importée, puis réimporter explicitement
   après revue avec `allowRepin: true` si l’épingle locale doit être remplacée.
   Aucune mise à jour automatique n’est effectuée.
