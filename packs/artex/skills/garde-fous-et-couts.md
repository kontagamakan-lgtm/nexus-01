---
name: garde-fous-et-couts
title: Garde-fous et coûts : approuver, borner et savoir s’arrêter
description: À utiliser pour encadrer une revue ou une suite d’actions. Réutilise les confirmations, le HITL, le budget, le périmètre et les traces existants sans créer de surveillance cachée.
tags: securite, garde-fou, approbation, budget
---

# Garde-fous, coûts et bruit

ARTEX combine approbations humaines, règles de périmètre, budgets de jetons et
de tours, et gouverneur de bruit. NEXUS-01 possède déjà le HITL, le périmètre
autorisé, le budget, les traces et l’arrêt d’urgence. Ce texte aide à les
utiliser sans en ajouter.

## Avant d’agir

- Confirme l’action et son périmètre si elle modifie un fichier ou un système.
- Borne le nombre d’étapes et la durée utile.
- Prévois un critère de succès et un critère d’arrêt clairs.
- Refuse une action qui dépasse le cadre, même si l’étape précédente a réussi.

## Anti-boucle et anti-bruit

Si plusieurs tentatives donnent le même résultat, arrête et change de méthode.
Ne répète pas une collecte déjà faite. Regroupe les lectures proches. Signale
les échecs au lieu de relancer indéfiniment. Utilise les traces existantes pour
prouver ce qui a été fait, sans ajouter de télémétrie.

## Livrable

Indique les actions planifiées, celles qui demandent confirmation, la limite de
budget ou de temps et la condition d’arrêt. En fin de travail, résume les coûts
observés ou « non mesuré » et les actions non exécutées.
