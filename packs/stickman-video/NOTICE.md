# Notice du pack Stickman Vidéo

Ce pack adapte les concepts et les textes de Stickman Video Director
(https://github.com/doorlessai/stickman-video-director), code sous licence MIT,
Copyright (c) 2026 Stickman Video Director contributors.

Les quatre compétences et les trois commandes sont des textes français réécrits
pour NEXUS-01. Aucun code, script, hook ni asset binaire n’est inclus : le pack
contient uniquement du Markdown, sa licence et son manifeste.

Modifications : vocabulaire simplifié, méthodes limitées aux outils existants de
NEXUS-01, séparation stricte des preuves et des accords humains, retrait de toute
promesse de rendu intégré. Les 20 styles A1 à A10 et B1 à B10 et les 20 compositions
de miniatures T01 à T20 sont résumés en français dans les compétences.

Les médias du dépôt source ne sont pas inclus et gardent leurs licences propres :
polices sous SIL OFL 1.1, audio sous CC0 1.0, CC BY 4.0 ou CC BY 3.0, images et
calques de rendu sous leurs licences respectives. La licence MIT du code ne couvre
pas ces médias. Aucune bibliothèque audio, aucune police et aucune image ne sont
embarquées dans NEXUS-01.

Un adaptateur externe optionnel se trouve dans `tools/stickman-engine/`, hors
Electron et hors pack. NEXUS-01 ne l’installe pas et ne le lance pas. Il vérifie les
prérequis, relit l’inventaire des styles et des miniatures, et relaie les commandes
du moteur local vers une installation séparée du dépôt source. Un wrapper MCP local
en lecture seule est fourni séparément dans le même dossier externe.

Licence : voir `LICENSE` (MIT).
