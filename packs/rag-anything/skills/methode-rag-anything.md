---
name: methode-rag-anything
title: Méthode RAG-Anything : documents multimodaux, preuves et limites
description: Point d’entrée du pack RAG-Anything adapté à NEXUS-01. Relie ingestion locale, blocs typés, index, recherche hybride et citations sans Python, MinerU, LightRAG ni service cloud.
tags: rag-anything, methode, multimodal, documents, index, preuves, limites
---

# Méthode RAG-Anything pour NEXUS-01

Ce pack adapte des concepts de RAG multimodal de RAG-Anything à NEXUS-01. Il
ne fournit ni moteur Python, ni LightRAG, ni MinerU, ni Docling, ni
PaddleOCR, ni embeddings, ni service cloud. Il s’appuie sur les outils,
documents, index et mémoires déjà présents.

## Principes

1. **Local d’abord** : les documents et images restent dans le dossier
   autorisé. Extraction, conversion, OCR et index se font localement.
2. **Blocs typés** : un document devient une liste ordonnée de blocs `text`,
   `image`, `table` et `equation`, avec page, légende et note quand elles
   existent. L’ordre et la provenance sont gardés.
3. **Un seul contrat** : le même format de bloc sert au texte, aux tableaux,
   aux equations et aux images. Aucun parseur n’est imposé.
4. **Preuve avant réponse** : chaque affirmation issue d’un document cite le
   fichier, la page ou l’extrait. Sans preuve, le dire.
5. **Secrets masqués** : toute clé, jeton ou mot de passe visible dans un
   document ou une image est signalé puis masqué avant analyse.
6. **Auto-évolution intacte** : le pack ne lit ni ne modifie
   `evolution.json`, les compétences d’évolution ni les commandes
   d’évolution. Aucun outil agent, onglet ou scénario n’est ajouté.

## Choix de la compétence

- Pour découper un document en blocs typés : `rag-contenu-multimodal`.
- Pour chunker, mapper les pages et décrire le graphe : `rag-index-graphe`.
- Pour choisir un mode de requête et citer les preuves :
  `rag-requete-hybride`.
- Pour analyser une image, un tableau ou une equation avec un modèle de
  vision : `rag-requete-vision`.
- Pour le statut, le cache, la reprise et la suppression :
  `rag-cycle-vie-documents`.

## Ce qui est retiré de RAG-Anything

Le paquet Python `raganything`, la dépendance `lightrag-hku`, les parseurs
MinerU, Docling et PaddleOCR, LibreOffice, les bibliothèques audio et vidéo
(faster-whisper, PyAV, SceneDetect, MoviePy, OpenCV), LibreOffice, les modèles
d’embedding et de vision externes, les clés d’API, le cache et le serveur
web, les embeddings cloud, les scripts d’installation, les tests et les
données d’exemple sont écartés. Seules les méthodes sont reprises.

## Comportement attendu

Annoncer uniquement ce que les outils NEXUS-01 savent faire : index
documentaire local, conversion MarkItDown optionnelle, OCR Tesseract ou Snow
Shot, lecture de fichiers du dossier autorisé, recherche BM25 des
compétences, mémoire projet, cerveau Obsidian et registre de preuves. Si un
document ou une image est illisible, le dire sans inventer. Toujours 62
outils, 12 onglets et 21 scénarios par défaut.
