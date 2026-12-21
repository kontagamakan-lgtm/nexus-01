# Notice du pack AFFiNE

Ce pack s’inspire des concepts publics du dépôt `toeverything/affine`
(https://github.com/toeverything/affine), branche `canary` consultée le
21 décembre 2026, version `0.27.5`, dernière version publiée `0.27.4`.

Le fichier `LICENSE` de la racine AFFiNE indique que le code hors
`packages/backend` et `packages/common/native` est distribué sous licence MIT
(Copyright (c) 2022-present TOEVERYTHING PTE. LTD. and affiliates). Les dossiers
`packages/backend/server` et `packages/common/native` (dont `y-octo`/OctoBase)
sont sous licence **AFFiNE Enterprise Edition (EE)**. Le Copilot et le serveur
MCP d’AFFiNE se trouvent dans le backend, sous licence EE : aucun code ni
prompt de ce dossier n’est repris ici.

## Adaptations

- Cinq compétences françaises originales pour NEXUS-01 :
  `affine-structuration-wiki`, `affine-plan-tableau-blanc`,
  `affine-copilote-documentaire`, `affine-journal-liens` et
  `affine-modeles-documents`. Elles réécrivent des méthodes générales de
  documentation, de tableau blanc, de journal, de base documentaire et de
  rédaction assistée. Elles ne copient pas les textes sources.
- Deux commandes originales : `/affine-doc` et `/affine-plan`.
- Six modèles de texte originaux en français dans la compétence
  `affine-modeles-documents` : journal quotidien, Cornell, one-pager, fiche de
  lecture, plan de projet et page wiki.
- Une fiche non importable `reference/mcp-externe.md` qui documente pourquoi la
  connexion MCP AFFiNE n’est pas activée maintenant.

## Éléments écartés

- Le serveur `packages/backend/server`, le dossier natif
  `packages/common/native` et le plugin Copilot : licence EE, non embarqués.
- L’application Electron AFFiNE complète : trop lourde et incompatible avec
  l’architecture de NEXUS-01.
- Les stickers, thèmes, assets binaires, workflows, scripts et paquets privés
  `@affine/templates`.
- Les paquets `@blocksuite/*` (MIT) ne sont pas installés dans le cœur : la
  version npm publiée `0.22.4` est en retard sur le dépôt `0.27.5` et leur
  intégration reste un POC isolé. Voir `docs/AFFINE.md`.

## Licence et limites

Le texte de ce pack est fourni sous licence MIT, avec attribution à AFFiNE.
AFFiNE, BlockSuite, leurs marques, leur serveur et leurs services restent
soumis à leurs propres licences et conditions. Ce pack ne donne aucun droit
supplémentaire aux outils de NEXUS-01, ne contient aucun script exécutable et
ne configure pas les fournisseurs de modèles.
