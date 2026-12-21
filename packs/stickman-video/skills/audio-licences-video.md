---
name: audio-licences-video
title: Gérer l’audio et les licences
description: Choisir voix, musique et effets avec preuves de licences : continuité des voix, preuve des droits, crédits prêts à coller. Refuser toute musique sans droits prouvés.
tags: stickman, video, audio, musique, licence, credits
related: preview-validation-video, cadrage-video-stickman
---

# Gérer l’audio et les licences

## But

Construire la bande sonore d’une vidéo stickman avec des droits prouvés : voix,
sous-titres, musique, effets et ambiances. Le code du dépôt source est sous licence MIT,
mais les médias gardent leurs licences propres. Un média sans droits prouvés est refusé.

## Étape 1 : voix et sous-titres

Garde une voix continue pour toute la vidéo : même timbre, même débit et même langue.
Enregistre la référence de la voix et du réglage utilisés. Aligne les sous-titres sur
la prise réelle, une idée par cue, en conservant la ponctuation et les pauses. Ne
change pas une voix approuvée sans accord explicite.

Une voix payante exige un accord, un fournisseur nommé et un plafond de crédits. Ne
promets jamais un fournisseur, un modèle ou un prix sans l’avoir vérifié. B10 se passe
de narration par défaut : n’ajoute pas de voix sans demande.

## Étape 2 : musique

Choisis la musique selon la scène, l’émotion, le rythme et la place laissée à la voix.
Évite un lit musical par défaut qui copie un exemple. Un silence court motivé est permis,
avec un retour ou un cue de fin. Omettre toute la musique exige une demande explicite.

Vérifie les droits avant l’usage. Ne mélange pas une musique dans le montage final tant
que sa licence n’est pas prouvée. Pour le moteur A, quand la musique est produite plus
tard par un fournisseur, écris que son origine reste `inconnue` tant que la piste réelle
n’est pas connue.

## Étape 3 : effets et ambiances

Place chaque effet sur le contact ou l’événement visible : pas de papier, pas de main,
pas de pas, pas de porte sans action correspondante. Respecte le matériau, la taille,
le lieu et l’époque. Ne mets pas de whoosh sur chaque zoom ou chaque coupe, ni de bip
sur chaque mot. Varie les prises pour les pas répétés. Les ambiances restent continues
et discrètes sous la voix. Pour B3, garde les sons de l’appareil stylisés sans les
présenter comme des enregistrements CRT authentiques.

## Étape 4 : bibliothèque audio du dépôt source

Le dépôt source fournit une bibliothèque audio de 890 fichiers, environ 250,2 Mio :
730 effets, 85 stingers, 44 transitions et 31 musiques. Les licences sont 825 fichiers
CC0 1.0, 59 fichiers CC BY 4.0 et 6 fichiers CC BY 3.0. Les 31 musiques sont sous
CC BY 4.0 avec attribution obligatoire.

Aucune de ces pistes n’est embarquée dans NEXUS-01. L’utilisateur peut exporter une
sélection avec le script externe du dépôt source, avec ses preuves et ses crédits, puis
la placer dans son projet. Ne suppose jamais qu’un fichier porte la même licence parce
que son nom ou son dossier ressemble à un autre. Une piste exportée garde son empreinte
et sa licence d’origine.

## Étape 5 : vérifier les droits

Pour chaque piste, lis la page réelle du titulaire ou de la bibliothèque autorisée, pas
seulement un extrait de recherche, un nom d’uploader ou la mention « libre de droits ».
Vérifie :

- les droits sur l’enregistrement et, si elle est séparée, sur la composition ;
- le droit de synchroniser avec une vidéo, de couper, boucler et mixer ;
- les plateformes de diffusion prévues et l’usage commercial ou monétisé ;
- l’attribution exigée et les autres restrictions.

Un accès au téléchargement, une métadonnée absente ou un crédit ne valent pas licence.
Un fichier généré par IA n’est pas automatiquement libre pour tous les usages. Une
licence limitée à une plateforme ne couvre pas une autre plateforme. Si les conditions
sont absentes, contradictoires, non commerciales alors que le projet est commercial,
ou incompatibles avec les modifications prévues, rejette la piste et cherche une
alternative équivalente. Ne contourne jamais un contrôle d’accès ou un paiement.

## Étape 6 : preuves et crédits

Avant le mix final, crée ou mets à jour deux fichiers dans le projet :
`music-provenance.json` et `music-credits.md`. La provenance contient :

- l’usage prévu : plateformes, usage commercial ou client, modifications, distribution
  du fichier brut ou du seul montage final, avec `inconnu` quand ce n’est pas confirmé ;
- pour chaque piste utilisée : titre, créateur, identifiant ou version, page officielle,
  source de téléchargement autorisée, chemin relatif local et SHA-256 ;
- la licence exacte, la date de vérification, l’URL des conditions, le chemin de la
  preuve enregistrée, la portée, les restrictions et l’attribution obligatoire ;
- les modifications réelles : extraits, fondus, gain, ducking, boucles, synchronisation ;
- une décision : `cleared_for_declared_use`, `rejected`, `unresolved` ou `not_used`,
  avec sa raison. Aucune garantie universelle n’est donnée.

Une piste `unresolved` réellement utilisée bloque la livraison finale et la
distribution : elle peut rester dans un brouillon local clairement étiqueté.
`music-credits.md` contient le texte prêt à coller dans la description ou les crédits,
avec le titre, le créateur, la source, le lien de licence et la mention des modifications
réelles. N’invente pas de crédit obligatoire quand la licence n’en demande pas.

## Étape 7 : accepter le mix

Compare chaque piste entendue dans le mix final à son empreinte et à l’usage déclaré.
Vérifie que les preuves sont accessibles et que l’attribution est complète. Écoute
aussi l’équilibre : une licence valide ne prouve pas une bonne qualité sonore ni un
bon niveau. Un contrôle technique ne remplace pas l’écoute.

## Limites

- Aucun audio, aucune police et aucune preuve de licence ne sont embarqués dans NEXUS-01.
- Aucun téléchargement, achat, message à un artiste ou publication sans accord explicite.
- Distingue `vérifié`, `déclaré` et `inconnu`. Ne présente jamais une supposition comme
  une preuve.
- N’écris aucun script et ne crée aucun outil. Utilise seulement les outils existants.
