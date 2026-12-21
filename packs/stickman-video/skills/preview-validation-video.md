---
name: preview-validation-video
title: Valider un aperçu vidéo
description: Imposer un aperçu court (environ 20 s, 60 s maximum), la revue de l’image et du son, l’accord humain avant tout rendu complet et la checklist de livraison.
tags: stickman, video, apercu, validation, accord
related: cadrage-video-stickman, audio-licences-video
---

# Valider un aperçu vidéo

## But

Empêcher un rendu complet ou une publication sans preuve visuelle, preuve sonore et
accord humain. Un script, un plan, un test technique, une capture fixe ou un prompt ne
valent pas accord. Un aperçu accepté autorise la suite du travail, pas un budget
supplémentaire.

## Règle d’or

1. Montre d’abord un aperçu court : environ 20 secondes, 60 secondes au maximum.
2. Regarde l’image à vitesse normale, une fois, sur le fichier réellement encodé.
3. Écoute le son complet à vitesse normale, sur le même fichier.
4. Demande un accord humain explicite avant tout rendu complet.
5. Ne déduis jamais un accord d’un silence, d’un test réussi ou d’un plan écrit.

## Étape 1 : préparer l’aperçu

Choisis un extrait représentatif : ouverture, action principale et fin. Garde le ratio
et le style validés. Marque l’aperçu comme `test_only` et `local_preview`, avec
`production_authorized: false` tant que l’accord manque.

Pour le moteur A, utilise la résolution la plus basse disponible pour les essais
représentatifs et fais confirmer la quantité de plans et le budget. Pour le moteur B,
vérifie que l’installation externe est prête avant de lancer un aperçu local. Si un
outil manque, dis exactement lequel et continue seulement ce qui ne dépend pas de lui.

## Étape 2 : revue de l’image

Relève chaque point avec un statut : `conforme`, `à corriger`, `en attente` ou
`non applicable`.

- Anatomie et liaisons : têtes, bras, mains, jambes et pieds restent connectés.
- Contacts : les mains touchent l’objet visible, les pieds restent au sol.
- Personnages : même dessin, mêmes couleurs et mêmes proportions d’un plan à l’autre.
- Style : le rendu correspond au style choisi et au ratio demandé.
- Mouvement : action lisible, pas de pose figée sans raison, pas de saut brusque.
- Décors : cohérence des lieux, des lumières et des axes.
- Texte : orthographe, lisibilité, zones sûres, pas de coupe ni de chevauchement.
- Sous-titres : alignés sur la parole réelle, une idée par cue, ponctuation conservée.

Pour B4, contrôle aussi les trois premières secondes et chaque plan de trois secondes
au maximum. Pour B8, ne valide pas une figure dessinée, étirée ou corrigée par code :
une pose manquante reste `en attente`. Pour B6, vérifie la liaison des membres et les
contacts avant de valider le mouvement.

## Étape 3 : revue du son

Écoute le mix complet, pas seulement des compteurs.

- Voix : continue, intelligible, même timbre et même débit. Une voix payante ou changée
  exige un accord.
- Sous-titres et paroles : synchronisation sur la prise réelle, pauses respectées.
- Musique : présente sous la voix, sans masquer les mots. Un silence court motivé est
  permis ; omettre toute la musique exige une demande explicite.
- Effets : placés sur le contact ou l’événement visible. Pas de whoosh automatique ni
  de bip sur chaque mot.
- Ambiances : continues et cohérentes avec le lieu.
- Montage son : pas de coupure, pas de saturation, retour propre après un silence.
- Crédits : chaque musique ou effet utilisé a sa preuve et son attribution.

## Étape 4 : rapport court

Rends un tableau avec : point, constat, statut, preuve ou limite. Ajoute la liste des
corrections localisées et la liste de ce qui reste `en attente`. Cite le fichier inspecté,
son empreinte SHA-256 si un outil existant la donne, sa durée et son format.

Répare seulement la zone touchée. Un changement de style, de ratio, de script, de voix
ou de musique invalide l’aperçu concerné et demande une nouvelle revue ciblée. Ne
relance pas tout le film pour une correction locale.

## Étape 5 : accord humain

Demande un accord explicite et séparé pour :

1. l’acceptation de l’aperçu et de ses corrections ;
2. la résolution finale, la durée finale et le budget total, tests compris ;
3. le rendu complet ;
4. la miniature et le kit de publication.
5. toute publication ou tout téléversement.

Note la date, la référence de l’aperçu et son empreinte. Un accord pour un aperçu ne
vaut pas accord pour un budget illimité. Une dépense nouvelle, une nouvelle voix payante
ou un nouveau fournisseur demande un nouvel accord. N’envoie jamais d’e-mail, ne
publie rien et ne mets aucune étoile sans demande explicite.

## Étape 6 : rendu complet et livraison

Après l’accord seulement, lance le rendu complet dans la limite du budget confirmé.
Contrôle l’encodage final : image, son, durée, ratio, sous-titres et crédits. Vérifie
que la miniature et les métadonnées correspondent au montage final.

Checklist de livraison :

- vidéo lisible, format et durée conformes ;
- image revue à vitesse normale ;
- son écouté en entier, voix et musique équilibrées ;
- sous-titres relus sur la version finale ;
- crédits audio prêts à coller et preuves de licence liées ;
- miniature relue sur mobile et fidèle au contenu ;
- titres, description et commentaire relus ;
- chaque point noté `vérifié`, `en attente` ou `non applicable`.

Une absence d’image ou de montage final laisse les points correspondants `en attente`,
jamais `vérifié`. Termine par une phrase sur ce qui est livré et ce qui reste en attente.

## Limites

- Aucune publication automatique, aucun téléversement, aucun appel payant, aucun
  téléchargement sans accord.
- Aucune mesure inventée : si l’outil manque, le point reste `en attente`.
- N’écris aucun script et ne crée aucun outil. Utilise seulement les outils existants.
- Les licences et les crédits suivent `audio-licences-video`.
