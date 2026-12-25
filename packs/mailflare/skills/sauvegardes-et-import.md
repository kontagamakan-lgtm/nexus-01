---
name: sauvegardes-et-import
title: Sauvegardes, import et export : préserver et vérifier les données
description: À utiliser pour préparer une sauvegarde, un import ou un export. Cadre périmètre, ordre des tables, format, essai isolé, contrôle des quantités et retour arrière, sans toucher aux données réelles.
tags: mailflare, sauvegarde, restauration, import, export
---

# Sauvegardes, import et export

Mailflare sauvegarde la base, restaure des sauvegardes et importe des
données Google Takeout. La méthode vise à éviter une perte ou un écrasement.

## Définir le périmètre

- Lister ce qui doit survivre : messages, dossiers, étiquettes, contacts,
  événements, fichiers, réglages, clés et journaux. Distinguer données
  métier, données dérivées (index, statistiques) et secrets.
- Dans Mailflare, les tables sauvegardées suivent un ordre de dépendance :
  les parents sont restaurés avant les enfants et supprimés dans l’ordre
  inverse. Chaque table appartient à un groupe documenté. Une table exclue
  doit avoir une raison explicite.
- Les sauvegardes anciennes doivent rester restaurables après une migration.
  Une migration ne se modifie jamais : on en ajoute une nouvelle.
- Les sauvegardes contiennent parfois des secrets en clair, comme le secret
  webhook d’un fournisseur : les stocker chiffrées, accès restreint.

## Import et export

- Export de boîte `.mbox` : en-têtes et texte seulement, pas les pièces
  jointes. Vérifier cette limite avant de déclarer l’archive complète.
- Google Takeout : importer courrier, contacts et Drive séparément, vérifier
  les doublons, les libellés, les pièces et les dates. Garder l’archive
  d’origine en lecture seule jusqu’à validation.
- Import de fichier, de contacts ou de calendrier : convertir dans un dossier
  isolé, comparer nombre d’éléments, échantillonner les dates, les adresses
  et les tailles, journaliser les rejets. Ne jamais importer directement
  dans les données réelles sans copie préalable.
- Une restauration se teste dans un environnement isolé ou une copie
  temporaire. Ne pas remplacer la base réelle, ne pas vider la corbeille ni
  supprimer l’original pendant l’essai.

## Vérifier une sauvegarde

1. Identifier la source, la date, la version et la personne qui l’a produite.
2. Contrôler l’intégrité (fichier lisible, empreinte si fournie, taille).
3. Restaurer dans un dossier temporaire et compter les éléments par type.
4. Ouvrir quelques exemples et vérifier les liens, pièces, libellés, fuseaux.
5. Noter les écarts, la durée, le plan de retour et qui valide.
6. Conserver au moins une copie hors ligne ou déconnectée, avec une durée
   de conservation et un propriétaire.

## Livrable

Tableau : données, source, format, dernière sauvegarde, dernière
restauration testée, écart connu, risque, action. Aucune donnée réelle n’est
modifiée, restaurée ou supprimée dans NEXUS.
