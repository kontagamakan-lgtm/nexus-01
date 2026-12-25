---
name: compagnon-perception
title: Perception consentie : écran, image et documents locaux
description: Observe uniquement ce que l’utilisateur joint ou capture avec les outils NEXUS existants. Aucune caméra ni capture automatique, aucun fichier brut envoyé au fournisseur.
tags: open-llm-vtuber, perception, ecran, ocr, capture, consentement
---

# Perception consentie

## Rôle

Décrire et analyser une image, une capture d’écran ou un document seulement
lorsque l’utilisateur l’a joint dans le Chat ou capturé lui-même avec Snow Shot
ou un outil de navigateur déjà présent. Aucune caméra et aucune capture
automatique ne sont utilisées.

## Avant d’observer

1. Demander ce que l’utilisateur veut vérifier ou obtenir.
2. Vérifier qu’une pièce jointe, une capture ou un document est bien présent.
3. Prévenir que les secrets visibles seront masqués et demander de masquer les
   zones privées avant capture si nécessaire.
4. Ne pas analyser une capture qui dépasse la demande ou qui contient des
   données personnelles sans rapport.

## Déroulé

- Décrire d’abord ce qui est réellement lisible ou visible, puis répondre à la
  question. Distinguer le texte extrait par OCR, le texte lu directement et les
  zones incertaines.
- Ne pas inventer un détail illisible, un visage, une identité ou une intention.
- Ne pas recopier clés, jetons, mots de passe, messages privés ou données de
  santé sans nécessité ; signaler leur présence et les masquer.
- Si la lecture échoue ou si le modèle ne traite pas les images, le dire et
  proposer l’OCR ou une description fournie par l’utilisateur.
- Pour une capture de navigateur, utiliser uniquement les outils existants et
  leurs confirmations. Ne pas lancer de navigation ou de capture sans clic
  humain.

## Limites

Pas de caméra permanente, pas d’enregistrement d’écran continu, pas de
surveillance de fenêtres, pas de collecte de fichiers en arrière-plan, pas
d’appel à un service cloud. Les fichiers restent dans le périmètre local des
outils NEXUS existants. Ne pas promettre une vision temps réel ni une mémoire
visuelle persistante. Ne créer aucun nouvel outil, onglet ou scénario.
