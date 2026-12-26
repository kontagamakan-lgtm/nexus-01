# Pack RAG-Anything pour NEXUS-01

Adaptation française, en Markdown seul, des concepts utiles de
`HKUDS/RAG-Anything` (MIT, Copyright (c) 2025 Data Intelligence Lab@HKU,
commit analysé `585cc6c2fe95fc1ee234e28c656f4251c974bd98`). Le pack contient
10 éléments : 6 compétences et 4 commandes.

Il relie les idées de RAG multimodal — blocs typés, page et légende, chunk et
mapping de pages, graphe d’entités, modes de requête, requête avec vision et
cycle de vie des documents — aux fonctions locales déjà présentes dans
NEXUS-01 : dossier autorisé, index documentaire local, conversion MarkItDown
optionnelle, OCR Tesseract ou Snow Shot, lecture de fichiers, mémoire projet,
cerveau Obsidian, registre de preuves, vérificateur de conclusions et
confirmations humaines.

## Éléments

| Élément | Type | Rôle |
| --- | --- | --- |
| `methode-rag-anything` | compétence | Point d’entrée, principes, limites et choix des autres compétences. |
| `rag-contenu-multimodal` | compétence | Découper un document en blocs ordonnés texte, image, tableau et équation avec page et légende. |
| `rag-index-graphe` | compétence | Chunker, mapper les pages par décalage et décrire entités, relations et hiérarchie. |
| `rag-requete-hybride` | compétence | Choisir un mode de requête, classer les preuves et citer fichier et page. |
| `rag-requete-vision` | compétence | Analyser image, tableau ou équation avec accord explicite et secrets masqués. |
| `rag-cycle-vie-documents` | compétence | Statut, cache par empreinte, reprise après échec et suppression sur demande. |
| `/rag-indexer` | commande | Préparer l’indexation locale d’un document ou d’un dossier. |
| `/rag-question` | commande | Répondre à une question avec preuves et citations. |
| `/rag-multimodal` | commande | Analyser une image, un tableau ou une équation avec accord. |
| `/rag-audit` | commande | Auditer la couverture de l’index, les échecs et les références mortes. |

## Synchronisation et auto-évolution

Le pack est synchronisé automatiquement au démarrage de NEXUS-01 avec import
manuel toujours disponible dans l’onglet **Revue**. Le module
`electron/rag-anything-pack.cjs` gère liste, manifeste SHA-256, épingles dans
`pack-pins.json`, audit `rag_anything_import` et
`rag_anything_import_blocked`, et refuse d’écraser une entrée existante. La
source `rag-anything` est distincte de l’auto-évolution : le pack ne lit ni
ne modifie `evolution.json`, ne crée aucun outil agent, aucun onglet et aucun
scénario. Aucune synchronisation GitHub automatique n’a lieu et aucun fichier
du pack ne s’exécute. Toujours 62 outils, 12 onglets et 21 scénarios par
défaut.

## Ce qui est retiré de RAG-Anything

- Paquet Python `raganything`, dépendance `lightrag-hku`, environnement
  virtuel `uv`, scripts d’installation et de test.
- Parseurs MinerU, Docling et PaddleOCR, modèles MinerU 3.x, conversion
  Office par LibreOffice, PaddlePaddle et PDFium.
- Fournisseurs de modèles, fonctions d’appel LLM, de vision et d’embedding,
  clés d’API, `text-embedding-3-large` et tout autre modèle distant.
- Traitements audio et vidéo : faster-whisper, PyAV, SceneDetect, MoviePy,
  OpenCV, détection de scènes et transcription.
- Stockage LightRAG, graphe et vecteurs persistés, serveur et interface web,
  files de travaux, cache de parsing externe et données d’exemple.
- Téléchargement de modèles, Hugging Face Hub, Docker et télémétrie.

## Limites

Le pack ne remplace ni un parseur de mise en page ni un moteur d’embeddings.
Il s’appuie sur l’index BM25 local et sur les liens de documents existants.
Les pages et légendes ne sont citées que si elles sont connues. Les secrets
visibles dans un document ou une capture doivent être masqués avant analyse.
