# Provenance du pack RAG-Anything

## Source analysée

- Dépôt source : `HKUDS/RAG-Anything`
- Licence : MIT, Copyright (c) 2025 Data Intelligence Lab@HKU
- Branche analysée : `main`, commit `585cc6c2fe95fc1ee234e28c656f4251c974bd98`
- Date du commit : 23 décembre 2026
- Analyse effectuée le 26 décembre 2026

## Fonctions du source étudiées

Analyse de documents par MinerU, Docling et PaddleOCR, liste de contenu
ordonnée avec blocs texte, image, tableau et équation, mapping des chunks
vers les pages, processeurs d’images, de tableaux et d’équations, modes
d’extraction de graphe multimodal, entités et relations pondérées, modes de
requête local, global, hybride, naïve, mixte et direct, requête avec contenu
multimodal et vision, citations, cache de parsing, statut de document,
reprise, annulation et suppression, traitement par lots.

## Adaptation retenue

Les fonctions sont transposées en méthodes Markdown utilisant les capacités
locales existantes : dossier autorisé, lecture de fichiers, conversion
MarkItDown optionnelle, OCR Tesseract ou Snow Shot, index documentaire local
avec BM25 et liens, recherche BM25 des compétences, mémoire projet, cerveau
Obsidian, registre de preuves, vérificateur de conclusions et confirmations
humaines. Les contenus sont rédigés en français et ne reprennent aucun code
ni aucune donnée du source.

## Vérifications prévues

- Audit d’extension des 10 éléments, sans script, sans outil exécutable et
  sans bloc de commande shell.
- Manifeste SHA-256 vérifié au chargement et épingles dans `pack-pins.json`.
- Import automatique au démarrage avec import manuel disponible dans la Revue.
- Source `rag-anything` distincte de l’auto-évolution.
- Aucun nouvel outil agent, aucun onglet et aucun scénario.
- Aucune mise à jour automatique du dépôt source n’est effectuée.

## Éléments explicitement écartés

Paquet Python `raganything`, `lightrag-hku`, MinerU, Docling, PaddleOCR,
LibreOffice, Pillow, ReportLab, WeasyPrint, Pygments, faster-whisper, PyAV,
SceneDetect, MoviePy, OpenCV, PaddlePaddle, PDFium, Hugging Face Hub,
fournisseurs de modèles, de vision et d’embeddings, clés d’API, stockage
LightRAG, graphe et vecteurs persistés, serveur et interface web, files de
travaux, cache externe, scripts d’installation, tests, exemples et
télémétrie.
