---
name: checklist-typescript
description: Checklist TypeScript avant livraison : pas de any implicite, types partagés cohérents, promesses gérées, unions validées, typecheck et tests de types lancés. Adaptée de rules/typescript d’ECC.
---
# Checklist TypeScript NEXUS-01

Adaptée de la checklist `rules/typescript` d’ECC pour NEXUS-01.

- [ ] Pas de `any` implicite. Préférer `unknown` puis un affinage explicite.
- [ ] Pas de `@ts-ignore` ni de `@ts-expect-error` sans commentaire qui explique pourquoi.
- [ ] Les types partagés entre le noyau, le pont Electron et l’interface restent synchronisés.
- [ ] Les fonctions publiques ont un type de retour explicite quand il n’est pas évident.
- [ ] Les unions de chaînes littérales sont validées aux frontières (IPC, fichiers, stockage).
- [ ] Les valeurs venant de l’extérieur (JSON, IPC, fichiers) sont vérifiées avant usage.
- [ ] Les promesses sont attendues ou leurs erreurs sont gérées ; pas de rejet silencieux.
- [ ] Les types de tests restent valides (`typecheck:tests`).
- [ ] Le rendu ne dépend d’aucun module Node ni de `require`.
- [ ] `typecheck` et `typecheck:tests` sont lancés, ou signalés comme non testés.

Rappel : un cast de type ne remplace pas une validation à l’exécution.
