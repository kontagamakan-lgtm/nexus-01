---
name: video-stickman
description: Cadrer une vidéo stickman : moteur A ou B, style parmi 20, format, storyboard, portes d’approbation et prochaine étape, sans lancement automatique.
---

# Commande /video-stickman

Prépare le cadrage d’une vidéo stickman à partir de la demande :

{{prompt}}

Utilise les compétences Stickman disponibles si elles sont importées :
`cadrage-video-stickman`, `preview-validation-video`, `audio-licences-video` et
`miniatures-publication-video`.

Réponds en six points courts :

1. **Moteur et style** : A (Model Engine, prompts pour modèle vidéo) ou B (Code Engine,
   rendu local externe), avec un style parmi A1 à A10 et B1 à B10. Si le choix est
   ambigu, propose deux options et attends la réponse.
2. **Format et son** : ratio (16:9 ou 9:16), durée visée, langue, voix, musique et
   effets. Rappelle que B10 se passe de narration par défaut.
3. **Storyboard** : tableau court plan / action / caméra / texte / son / durée.
4. **Prompts et références** : ce qui doit rester identique (personnages, style, voix)
   et les références à fournir. Pour A, promets des prompts autonomes ; pour B,
   indique le prérequis du moteur local externe.
5. **Portes d’approbation** : aperçu court d’environ 20 s (60 s maximum), revue de
   l’image et du son, accord humain avant rendu complet, budget et licences audio à
   confirmer.
6. **Prochaine étape** : la première action utile, sans lancement automatique.

Règles : n’accorde aucun budget, aucun droit et aucune publication ; ne prétends pas
rendre une vidéo sans outil ni moteur externe ; ne promets pas de mesure non vérifiée ;
n’écris aucun script et ne crée aucun nouvel outil.
