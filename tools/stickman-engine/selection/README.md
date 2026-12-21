# Sélection externe légère — polices OFL et sons CC0

Kit portable optionnel, hors de l’application NEXUS-01 et hors bundle. Il accompagne
l’adaptateur `tools/stickman-engine/` ; le dossier `tools/` n’est pas inclus dans
`build.files` ni dans l’asar. L’installation complète du dépôt source garde sa
bibliothèque complète ; cette sélection est un jeu léger de départ : les polices de
sous-titres et de titres déjà utilisées par le moteur et cinq sons courts pour les
premiers projets et les tests. L’adaptateur ne la charge pas automatiquement.

## Contenu

Médias et preuves : **441 925 octets**, soit moins de 0,5 Mo avec les fichiers de
description. Aucun asset lourd : pas de musique longue, pas de vidéo, pas d’image.

### Polices — 3 fichiers TTF, 277 164 octets, SIL Open Font License 1.1

| Fichier | Usage | Taille | Preuve de licence |
|---|---|---|---|
| `ArchivoBlack.ttf` | Titres et sous-titres épais (B6) | 90 988 octets | `OFL-ArchivoBlack.txt` |
| `ComicNeue-Regular.ttf` | Sous-titres et lettrage manuscrit arrondi (B1 et B2) | 54 012 octets | `OFL-ComicNeue.txt` |
| `Nunito.ttf` | Ouvertures et titres arrondis (B4), instance statique 900 | 132 164 octets | `OFL-Nunito.txt` |

`fonts/provenance.json` donne pour chaque police l’empreinte SHA-256 du TTF et du
fichier OFL, l’auteur, la source, l’usage et l’avis de copyright. Les fichiers
`OFL-*.txt` contiennent l’avis d’origine et le texte complet de la SIL Open Font
License 1.1. Les polices sont copiées sans modification depuis
`skills/directing-stickman-videos/assets/fonts` du dépôt source, commit
`d0a258a6d01139b2671c23f39d218ad15f287da2`. `Nunito.ttf` est l’instance statique
`wght=900` produite par le dépôt source à partir de Google Fonts ; elle reste sous
OFL 1.1 avec l’avis d’origine.

### Sons — 5 fichiers audio, 93 284 octets, CC0 1.0

| Identifiant | Titre | Catégorie | Format et taille | Auteur | Source |
|---|---|---|---|---|---|
| `kenney-interface-click-001` | Click 001 | interface | OGG, 4 876 octets | Kenney | https://kenney.nl/assets/interface-sounds |
| `kenney-rpg-book-flip1` | Book Flip1 | papier et livre | OGG, 18 248 octets | Kenney | https://kenney.nl/assets/rpg-audio |
| `artisticdude-swishes-swish-1` | Swish 1 | transition | WAV, 34 138 octets | artisticdude | https://opengameart.org/content/swishes-sound-pack |
| `kenney-impact-impact-soft-medium-000` | Impact Soft Medium 000 | impact | OGG, 5 351 octets | Kenney | https://kenney.nl/assets/impact-sounds |
| `rubberduck-water-40-bubble-01` | bubble 01 | bulle et pop | OGG, 30 671 octets | rubberduck | https://opengameart.org/content/40-cc0-water-splash-slime-sfx |

Les cinq sons sont sous **CC0 1.0** ; aucune attribution n’est exigée. Les crédits et
les sources sont tout de même fournis dans `sounds/CREDITS.md`. Le dossier
`sounds/` (151 037 octets avec les preuves) a été produit par l’outil du dépôt source :
`node scripts/audio-library.mjs export --ids ... --out ...`.

### Preuves de licence

- **Polices** : `fonts/OFL-*.txt` et `fonts/provenance.json` (empreintes, copyright,
  source et commit).
- **Sons** : `sounds/audio-selection.json` (identifiant, auteur, URL source, licence
  `CC0-1.0`, empreinte SHA-256, chemins de preuve relatifs), `sounds/CREDITS.md`,
  `sounds/evidence/*/acquisition.json`, les licences d’origine des packs et
  `sounds/licenses/CC0-1.0-legalcode.html.txt`.

Les licences des médias restent séparées de la licence MIT du code de NEXUS-01 et de
celle du dépôt source. Le test `test/stickman-engine.test.ts` vérifie les empreintes,
les preuves, la liste blanche d’extensions, la taille totale et l’absence de `tools`
dans `build.files`.
