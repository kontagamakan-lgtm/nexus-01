---
name: affine-plan-tableau-blanc
title: Planifier un tableau blanc, une table ou un kanban
description: Transformer une idée en plan de tableau blanc, carte mentale Mermaid ou SVG, tableau Markdown, kanban ou galerie, sans onglet supplémentaire et sans dépendance lourde.
---
# Planifier un tableau blanc, une table ou un kanban

Version légère et originale pour NEXUS-01 des usages « Edgeless » et
« Data View » d’AFFiNE. Le résultat reste du texte ou du Markdown dans la
conversation ou dans un document, sans nouvel onglet et sans moteur graphique
lourd.

## Tableau blanc et carte mentale

1. **But** : formuler la décision ou le parcours à visualiser en une phrase.
2. **Nœuds** : lister 5 à 12 cartes maximum, une idée par carte.
3. **Liens** : indiquer pour chaque lien le sens et le type (dépendance,
   séquence, opposition, source).
4. **Groupes** : regrouper par thème, étape ou responsable.
5. **Légende** : expliquer les couleurs ou symboles si le rendu en utilise.
6. **Rendu léger** : proposer un diagramme Mermaid dans un bloc de code
   `mermaid`, ou une description SVG courte et lisible. Ne pas prétendre avoir
   dessiné un canevas interactif si seul le texte est produit.

Exemple de carte mentale Mermaid :

```mermaid
mindmap
  root((Projet))
    Cadrage
      Objectif
      Contraintes
    Réalisation
      Étapes
      Risques
    Suivi
      Décisions
      Actions
```

Exemple de plan SVG minimal (à coller dans un document ou à décrire si le rendu
SVG n’est pas affiché) :

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120" role="img" aria-label="Plan simple">
  <rect x="10" y="40" width="100" height="40" rx="8" fill="#e0f2fe" stroke="#0284c7"/>
  <text x="60" y="65" text-anchor="middle" font-size="12">Cadrage</text>
  <line x1="110" y1="60" x2="170" y2="60" stroke="#64748b"/>
  <rect x="170" y="40" width="120" height="40" rx="8" fill="#dcfce7" stroke="#16a34a"/>
  <text x="230" y="65" text-anchor="middle" font-size="12">Livrable</text>
</svg>
```

## Tableau Markdown

- Définir les colonnes avant les lignes : titre, statut, responsable,
  échéance, preuve ou lien.
- Une ligne par élément, sans cellule vide ambiguë : écrire « non défini ».
- Trier par priorité, puis par échéance.
- Pour les documents, ajouter une colonne source et une colonne date de
  vérification.
- Ne pas mettre de secrets ni de données personnelles dans un tableau partagé.

## Kanban en Markdown

Utiliser une section par état, par exemple `À faire`, `En cours`, `En revue`,
`Terminé`, avec des cases à cocher et la mention du responsable :

- [ ] Rédiger la note de cadrage — responsable : à préciser
- [ ] Vérifier les sources — échéance : à préciser
- [x] Relire le titre et le résumé

## Galerie ou fiches

Pour une vue galerie, produire une fiche courte par élément : titre, résumé en
deux lignes, image ou icône facultative, statut, lien. Éviter les assets
binaires : décrire l’image plutôt que l’embarquer.

## Avant d’écrire

- Montrer le plan ou le tableau et demander l’accord de l’utilisateur.
- Vérifier que les noms de colonnes et les statuts correspondent à son besoin.
- Ne pas ajouter de nouvel outil, de nouvel onglet ou de dépendance.
- Signaler clairement les limites : un tableau Markdown n’est pas une base
  interactive ; un plan Mermaid n’est pas un canevas éditable.
