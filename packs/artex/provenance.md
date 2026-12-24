# Provenance du pack ARTEX

- Dépôt source : https://github.com/baarai/artex
- Commit analysé : `b2431c18ea98e10cb47f14b6d710770a74744ec1`
- Date du commit source : 24 décembre 2026
- Licence source : GNU AGPL-3.0
- Fichier de licence copié : `LICENSE`
- Adaptation : textes français originaux pour NEXUS-01, Markdown seul.

## Éléments repris comme concepts

Sécurité sous autorisation, carte des actifs et des preuves, séparation entre
faits et constats, citation exacte et provenance, contre-preuve, vérification
contradictoire, revue de code défensive, approbations humaines, budgets,
anti-boucle, contenu non fiable, amélioration mesurée en ombre et leçons
candidates.

## Éléments retirés

Toute l’infrastructure d’attaque et d’automatisation d’ARTEX : serveur, UI,
base, Docker, scanner réseau, fuzzing, proxy, capture de trafic, outils Kali,
Ghidra, JEPA, Android, scripts d’exploitation, charges utiles, PoC exécutés,
Dreamer, télémétrie, notifications et boucles autonomes.

## Mise à jour

Aucune mise à jour automatique n’existe. Un humain remplace les fichiers
Markdown, régénère `manifest.json`, vérifie le diff, puis réimporte avec
`allowRepin`. Une empreinte différente sans `allowRepin` refuse l’import et
écrit un événement d’audit `artex_import_blocked`.

## Limites

Le pack ne contient ni outil de sous-agent, ni serveur, ni hook de session, ni
télémétrie, ni script exécutable. Il ne remplace pas un test d’intrusion réel
autorisé et ne fournit aucune charge d’exploitation.
