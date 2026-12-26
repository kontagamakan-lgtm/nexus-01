---
name: rag-index-graphe
title: Index et graphe : chunks, pages, entités et liens
description: Chunker un texte, garder la page d’origine sans recherche ambiguë, puis décrire entités, relations pondérées et hiérarchie. S’appuie sur l’index local, les liens de documents et la mémoire apprenante existants.
tags: rag-anything, index, chunk, page, graphe, entites, relations
---

# Index et graphe : chunks, pages, entités et liens

RAG-Anything mappe chaque chunk vers ses pages en rejouant les décalages du
chunker, pas en cherchant le texte. Il construit aussi un graphe
d’entités et de relations. Voici l’adaptation locale.

## Chunk et page

1. Découper le texte en morceaux d’environ mille caractères avec un
   chevauchement court, sans couper un tableau ni une formule.
2. Associer à chaque chunk la plage de pages de ses blocs d’origine. Garder
   le décalage, pas une recherche de texte : un texte répété garde ainsi sa
   page exacte.
3. Construire ou mettre à jour l’index avec `doc_index_build`. La recherche
   se fait ensuite avec `doc_index_search` et son classement BM25.

## Entités et relations

- Une entité est un titre, un nom de tableau, une image décrite, une
  équation ou un concept important.
- Une relation relie deux entités avec un poids faible, moyen ou fort et une
  courte justification.
- La relation `belongs_to` garde la hiérarchie : section, sous-section,
  bloc.
- Les modes d’extraction de RAG-Anything deviennent des choix de coût :
  `skip` garde les chunks sans extraction, `packed` regroupe plusieurs
  descriptions en un seul passage, `per_item` traite chaque élément, et le
  mode historique reste ponctuel.

## Réutilisation locale

Le graphe de compétences (`skills:graph`), les liens de connaissances et les
liens de documents de l’index existent déjà. Ne pas créer de second store :
décrire les entités et relations dans la note ou la mémoire projet, avec
source et page.
