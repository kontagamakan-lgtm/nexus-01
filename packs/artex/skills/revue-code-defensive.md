---
name: revue-code-defensive
title: Revue de code défensive : entrées, frontières et corrections sûres
description: À utiliser pour une revue statique et autorisée de code local. Examine les entrées, les frontières de confiance et les erreurs sans exécuter d’exploit, sans charge malveillante et sans scanner réseau.
tags: securite, code, revue, defense
---

# Revue de code défensive

Adapte les principes d’audit source d’ARTEX à une revue locale sous
autorisation. Ne lance pas de fuzz, de scan, de shell offensif ou de charge
d’exploitation. Ne copie pas de code l’univers source ; propose des corrections
descriptives ou des tests locaux non destructifs si l’utilisateur le demande.

## Inventaire

- Points d’entrée : routes, formulaires, fichiers, messages, commandes, imports.
- Frontières de confiance : interface, API, base, sous-processus, réseau.
- Contrôles existants : validation, session, permissions, échappement.
- Actifs sensibles : secrets, jetons, fichiers, données personnelles.
- Erreurs : promesses rejetées, entrées non validées, chemins non confinés.

## Méthode

Pour chaque point d’entrée, décris le flux vers une frontière sensible et note
le contrôle attendu. Vérifie d’abord si un garde-fou partagé s’applique. Sépare
le constat observé de la simple hypothèse. Pour chaque problème, indique le
fichier, la ligne, la preuve, l’impact possible et une correction minimale.

## Limites

Ne fabrique pas de vulnérabilité, ne fournis pas de charge utile d’attaque et
ne demande pas de secret. Ne modifie le code que dans le périmètre autorisé et
avec confirmation. Ne prétends pas avoir exécuté un test que tu n’as pas lancé.
