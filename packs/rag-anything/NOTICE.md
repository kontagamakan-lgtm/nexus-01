# NOTICE — Pack RAG-Anything pour NEXUS-01

## Source

- Projet : RAG-Anything
- Dépôt : https://github.com/HKUDS/RAG-Anything
- Auteur : Copyright (c) 2025 Data Intelligence Lab@HKU
- Licence du code source : MIT
- Commit analysé : `585cc6c2fe95fc1ee234e28c656f4251c974bd98` (branche `main`)
- Date d’analyse : 26 décembre 2026

## Adaptation

Les compétences et commandes de ce pack sont des textes français originaux
inspirés des concepts du projet source. Elles ne copient ni les invites
d’origine, ni le code Python, ni les données d’exemple. Le pack est fourni
sous la licence MIT reproduite dans `LICENSE` et n’est pas une publication du
projet RAG-Anything.

Les concepts retenus sont la liste de contenu typée avec page et légende, le
mapping des chunks par décalage, le graphe d’entités et de relations avec
poids, les modes de requête, la requête enrichie par vision et le suivi du
cycle de vie des documents. Ils s’appuient uniquement sur les fonctions déjà
présentes dans NEXUS-01.

## Éléments non repris

Sont écartés : le paquet Python `raganything`, `lightrag-hku`, MinerU,
Docling, PaddleOCR, LibreOffice, Pillow, ReportLab, WeasyPrint, Pygments,
faster-whisper, PyAV, SceneDetect, MoviePy, OpenCV, PaddlePaddle, PDFium,
Hugging Face Hub, les fournisseurs de modèles et d’embeddings, les clés
d’API, le stockage et le serveur LightRAG, l’interface web, les files de
travaux, les scripts d’installation, les tests et les exemples.

## Auto-évolution

La source `rag-anything` est distincte de l’auto-évolution de NEXUS-01.
L’installation ou la suppression d’un élément du pack ne modifie jamais
`evolution.json`, les compétences d’évolution ni les commandes d’évolution.
