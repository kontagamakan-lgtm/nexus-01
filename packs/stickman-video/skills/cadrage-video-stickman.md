---
name: cadrage-video-stickman
title: Cadrer une vidéo stickman
description: Transformer un sujet, un article ou un script en brief vidéo stickman : choisir moteur A ou B et un style parmi 20, fixer format, durée et son, puis produire un storyboard et des prompts autonomes.
tags: stickman, video, storyboard, style, cadrage
related: preview-validation-video, audio-licences-video
---

# Cadrer une vidéo stickman

## But

Transformer un sujet, un article ou un script en brief vidéo stickman prêt à produire.
Le brief fixe le moteur, le style, le format, la durée, le son et les portes
d’approbation. Le storyboard et les prompts sont des textes : aucun rendu n’est lancé
par cette méthode.

## Entrées à demander

1. Le sujet, l’article ou le script source.
2. Le public, la langue et le message principal.
3. Le format : 16:9 paysage ou 9:16 vertical.
4. La durée visée et le nombre de plans si l’utilisateur les connaît.
5. Le son : voix, sous-titres, musique, effets et ambiances.
6. Le moteur et le style s’ils sont déjà choisis.
7. Le budget et les outils autorisés. S’ils manquent, ne dépense rien et ne promets rien.

Si une entrée manque, continue avec ce qui est fourni et note le manque comme `inconnu`.
Ne comble jamais un trou par une supposition présentée comme un fait.

## Étape 1 : choisir le moteur

- **A · Model Engine** : des prompts décrivent les plans et les actions. Un modèle vidéo
  génère les clips. L’utilisateur confirme la plateforme et le budget. Aucun appel
  payant n’est lancé sans accord explicite.
- **B · Code Engine** : le rendu est fait localement par du code, avec des scripts, des
  polices et FFmpeg. Il exige Node 20 ou plus, Python 3, ffmpeg, ffprobe et des modules
  Node locaux. NEXUS-01 n’embarque ni ce moteur ni ses dépendances. Sans installation
  externe vérifiée, livre seulement le brief, le storyboard et les prompts.

Si l’utilisateur n’a pas choisi de moteur, présente les deux groupes sans les classer.
N’oriente vers un moteur précis que s’il demande une recommandation.

## Étape 2 : choisir un style parmi 20

Réponds avec l’identifiant et le nom. Attends le choix avant de détailler le storyboard.

### Moteur A

- **A1 · Classique noir et blanc** : fond noir ou blanc, lignes minimales, métaphores
  fortes. Sciences, croissance personnelle, explications.
- **A2 · Pop moderne** : graphismes tech nets ou couleurs vives, mouvement rapide.
  Outils IA, produits techniques, aventures colorées.
- **A3 · Caverne préhistorique** : traits encrés bruts, paroi rocheuse, réactions
  larges. Satire du travail, humour noir, fables.
- **A4 · Récit douillet** : lumière douce, gestes subtils, scènes du quotidien.
  Sentiments, relations, récits d’apprentissage.
- **A5 · Cartoon historique** : contours épais, visages expressifs, décors colorés
  d’époque. Histoire, civilisations, vie quotidienne d’autrefois.
- **A6 · Amber Noir** : lumière ambrée, ombres profondes, suspense cinématographique.
  Thrillers à rebondissement, uchronies, fables modernes.
- **A7 · Rubber Hose** : décors peints vintage, comédie physique élastique. Comédie
  absurde, fables quotidiennes, courts récits portés par la musique.
- **A8 · Studio Ghibli** : paysages peints lumineux, mouvement vif. Voyages, aventures
  quotidiennes, histoires de métier.
- **A9 · Bac à sable voxel** : mondes en blocs, déplacements rapides, mécanismes
  lisibles. Aventures courtes, énigmes de construction, missions de sauvetage.
- **A10 · Papier animé** : personnages en papier découpé, théâtre miniature.
  Fables sans dialogue, comédie physique, surprises du quotidien.

### Moteur B

- **B1 · Line art minimal** : dessins à l’encre et textes clés sur fond presque blanc.
  Explications pédagogiques, science, démonstrations.
- **B2 · Dessin coloré à la main** : scènes quotidiennes colorées, traits fins,
  mouvement doux. Sommeil, habitudes, psychologie du quotidien.
- **B3 · Télévision rétro** : écrans sombres, personnages lumineux, scanlines.
  Faits curieux, comportement animal, mystères courts.
- **B4 · Thriller de survie** : lumière et ombre tranchées, lieux familiers étranges.
  Règles de survie, légendes urbaines, évacuations.
- **B5 · Explication par avatar** : hôte illustré récurrent, typographie forte,
  métaphores visuelles. Explications incarnées, culture populaire, commentaire.
- **B6 · Animation mème** : visages exagérés, coupes rapides, chute nette. Histoire
  insolite, arnaques, comédies à rebondissement.
- **B7 · Théâtre pixel** : personnages pixel dans des décors de jeu. Choix de vie,
  fables de jeu vidéo, humour noir.
- **B8 · Mythologie grecque** : décors mythiques peints, lumière dorée, personnages
  deux dimensions expressifs. Mythes grecs, légendes, pouvoir et destin.
- **B9 · Tableau blanc** : trait fin noir qui dessine, étiquette et corrige un schéma.
  Psychologie, habitudes, processus, comparaisons.
- **B10 · Tranche de vie** : personnages blancs dans une scène nocturne froide ou un
  intérieur chaud. Téléphone, occasions manquées, petits choix. Sans narration par défaut.

## Étape 3 : format, durée et son

Fixe le ratio, la durée totale et le découpage en plans. Pour un format vertical,
vérifie que le sujet tient dans les zones sûres. Pour B4, garde chaque plan d’ouverture,
de corps et de fin à trois secondes au maximum.

Sépare les couches de son : voix continue, sous-titres alignés sur la prise réelle,
musique, effets et ambiances. B10 se passe de narration par défaut. Pour les autres
styles, confirme la voix, la langue et la musique. Ne promets jamais une musique, une
voix ou un effet sans source et sans licence prouvée.

## Étape 4 : storyboard

Produis un tableau court avec : plan, action visible, mouvement de caméra, texte ou
sous-titre, son, durée et référence utile. Ajoute une phrase sur le début, le milieu et
la fin. Chaque plan montre une action claire et un changement visible. Évite les plans
décoratifs sans fonction.

Sépare les rôles des références : identité du personnage, style, décor, accessoire,
voix. Une référence de style ne prouve pas l’identité d’un personnage. Pour les styles
qui peignent des personnages, ne promets pas de les dessiner par code si le contrat du
style l’interdit.

## Étape 5 : prompts autonomes pour le moteur A

Pour chaque plan, écris un prompt utilisable seul. Répète mot pour mot les ancres de
personnage et de style. Garde les blocs de style fixes et fais varier seulement la scène
et l’action. Pour A7, garde les quatre blocs figés du style. Pour A8, décris la scène et
l’action sans refaire le personnage. Indique le format, la durée visée, les références
et les réglages utiles. Ajoute les consignes de montage et de son séparément du prompt
d’image.

Pour le moteur B, indique le style, le ratio, les polices autorisées, les calques ou
productions locales nécessaires et le chemin du projet. Rappelle que le moteur local
est externe et non installé par NEXUS-01.

## Étape 6 : portes et livraison

Termine par les portes : accord du storyboard, aperçu court d’environ 20 secondes et
60 secondes au maximum, revue de l’image et du son, accord humain avant rendu complet,
confirmation du budget et vérification des licences audio. Utilise
`preview-validation-video` pour les portes et `audio-licences-video` pour la musique,
les effets et les crédits. Propose la miniature et la publication seulement après
accord, avec `miniatures-publication-video`.

## Limites

- Aucun moteur de rendu n’est intégré à NEXUS-01. Aucun paiement, aucun téléchargement
  et aucune publication ne se font sans accord explicite.
- Ne prétends jamais mesurer une durée, un coût ou une qualité sans outil ni preuve.
- N’écris aucun script et ne crée aucun nouvel outil. Utilise seulement les outils
  existants.
- Ne copie pas les 113 références brutes du dépôt source : ce texte les résume.
