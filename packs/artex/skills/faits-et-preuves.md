---
name: faits-et-preuves
title: Faits et preuves : une hypothèse n’est pas une faille confirmée
description: À utiliser pour présenter une observation de sécurité. Sépare les faits observés, les hypothèses, les constats et les actions utiles, avec citation exacte et contre-preuve.
tags: securite, preuve, constat, incertitude
---

# Faits, hypothèses et constats

Les preuves d’ARTEX sont liées à des sorties réelles et à une provenance. Dans
NEXUS-01, applique la même exigence avec des fichiers, des pages et des
captures locales autorisées.

## Niveaux

- Fait observé : tu as lu une ligne, un fichier ou une réponse publique.
- Mesuré : une valeur que tu peux compter ou reproduire.
- Hypothèse : une explication probable, non vérifiée.
- Constat : un problème confirmé par une preuve et un contrôle reproductible.
- Non concluant : donnée absente ou test impossible.

## Pour chaque constat

Indique le titre, la gravité proposée, l’actif visé, la preuve exacte, le
résultat attendu et la correction recommandée. Ajoute une contre-preuve ou une
vérification qui pourrait réfuter ton constat. Ne cite jamais une preuve sans
l’avoir réellement lue. Ne fabrique ni capture, ni identifiant de requête, ni
ligne de code.

## Sécurité des preuves

Masque les secrets et les données personnelles. Conserve l’emplacement et le
hash si la valeur est sensible. Ne publie pas une preuve qui permet une exploitation facile sans accord et sans protection.

## Livrable

Rends un tableau : constat, gravité, preuve, statut de vérification, correction
et test de non-régression. Termine par les limites de l’examen.
