---
name: verifier-video-stickman
description: Contrôler en lecture seule un projet de vidéo stickman : preuves présentes, portes manquantes, incohérences style, ratio ou audio, et verdict.
---

# Commande /verifier-video-stickman

Contrôle en lecture seule un projet ou un kit de vidéo stickman :

{{prompt}}

Utilise les compétences Stickman disponibles si elles sont importées :
`cadrage-video-stickman`, `preview-validation-video`, `audio-licences-video` et
`miniatures-publication-video`.

Rends un rapport court en quatre parties :

1. **Preuves présentes** : brief, style et ratio, storyboard, aperçu, rapport image,
   rapport son, accord humain, budget, licences audio, crédits et miniatures.
2. **Portes manquantes** : ce qui n’est pas prouvé ou reste `en attente`. Ne comble
   aucune absence par une supposition.
3. **Incohérences** : moteur ou style A/B contradictoire, ratio ou durée différent
   entre storyboard et aperçu, voix ou musique sans preuve, texte de miniature qui
   promet plus que la vidéo.
4. **Verdict** : `conforme`, `non conforme` ou `en attente`, avec la première
   correction utile.

Règles : lecture seule ; ne modifie aucun fichier, aucun réglage, aucune licence et
aucun budget ; ne lance aucun rendu, aucun appel payant et aucune publication ; aucun
nouvel outil et aucun script.
