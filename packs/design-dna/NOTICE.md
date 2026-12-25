# Notice du pack Design DNA

Ce pack adapte les concepts du projet Design DNA (https://github.com/OzyAcc/design-dna),
Copyright (c) 2026 OzyAcc, distribué sous licence MIT.

Les cinq compétences et la commande `/design-dna` sont des textes français réécrits
pour NEXUS-01. Aucun code, script ni hook n’est inclus : le pack contient uniquement
du Markdown et son manifeste.

Modifications : vocabulaire simplifié, méthodes limitées aux outils existants de
NEXUS-01, séparation stricte des statuts de preuve et retrait de toute promesse de
moteur de rendu intégré. Le pack ne contient que du Markdown et son manifeste.
Un adaptateur externe optionnel Python/Playwright (avec Pillow et numpy) est fourni
séparément dans `tools/design-dna-engine/`, hors Electron et hors pack. Il traite les mesures, le
rendu PNG, la comparaison de pixels et les bundles `.dnab` non chiffrés. NEXUS-01 ne
l’installe pas et ne le lance pas.

Licence : voir `LICENSE` (MIT).
