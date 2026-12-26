---
name: rag-contenu-multimodal
title: Contenu multimodal : blocs typés, page et légende
description: Découper un document local en blocs ordonnés texte, image, tableau et équation avec page, légende et note. Conversion MarkItDown, OCR et lecture se font localement, sans parseur externe ni service cloud.
tags: rag-anything, contenu, multimodal, blocs, page, legende, ocr
---

# Contenu multimodal : blocs typés

RAG-Anything décrit un document comme une liste ordonnée de blocs. Reprends
ce contrat avec les outils NEXUS-01 déjà présents.

## Contrat de bloc

- `type` : `text`, `image`, `table`, `equation` ou `custom`.
- `page` : numéro de page quand il est connu, sinon vide.
- `contenu` : texte du bloc, texte Markdown du tableau, code LaTeX de
  l’équation ou chemin local de l’image.
- `legende` et `note` : listes de textes courts, vides si absentes.
- `source` : chemin du fichier et ordre du bloc dans le document.

## Marche à suivre

1. Vérifier que le fichier est dans le dossier autorisé avec `fs_info`.
2. Lire le texte avec `fs_convert` ou, pour un PDF, DOCX ou XLSX, l’index
   documentaire local. Si MarkItDown est installé, il sert d’extracteur
   optionnel ; sinon l’extracteur intégré reste le repli.
3. Pour une image ou une page scannée, utiliser `ocr_image` ou une capture
   Snow Shot sur clic. Ne jamais envoyer l’image brute sans accord.
4. Repérer les tableaux Markdown et les formules LaTeX visibles. Les garder
   tels quels, sans les simplifier.
5. Numéroter les blocs dans l’ordre du document et garder la page.
6. Masquer les secrets avant tout résumé ou envoi à un modèle.

## Limites

Aucun parseur MinerU, Docling ou PaddleOCR n’est embarqué. Une mise en page
complexe peut perdre des colonnes ou des images : le signaler dans la légende
du bloc concerné. Ne jamais inventer une page ou une légende absente.
