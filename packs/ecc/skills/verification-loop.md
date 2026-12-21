---
name: verification-loop
description: Boucle de vérification honnête : build, types, lint, tests, sécurité et diff. Sépare « vérifié localement » de « cible non testée ». Aucune commande sans confirmation.
---
# Boucle de vérification NEXUS-01

Objectif : prouver ce qui fonctionne et dire clairement ce qui n’a pas été testé.
Tu ne lances une commande qu’avec `shell_run`, après confirmation humaine. Sans résultat d’outil, rien n’est vérifié.

## Ordre conseillé

1. **Périmètre** : lister les fichiers touchés ou le diff. Vérifier qu’aucun fichier hors périmètre n’est modifié.
2. **Build** : lancer la compilation ou le build du projet.
3. **Types** : lancer le contrôle de types, y compris les tests quand le projet le permet.
4. **Lint** : lancer le linter du projet.
5. **Tests** : lancer les tests les plus ciblés qui couvrent le changement. Si un test échoue, corriger la cause au lieu de masquer l’échec.
6. **Sécurité** : vérifier secrets, caractères invisibles, scripts non attendus, permissions et dépendances nouvelles.
7. **Diff** : relire le diff final et repérer les oublis, commentaires trompeurs ou fichiers temporaires.

## Règles

- Chaque commande est annoncée avant exécution, avec son but.
- Ne jamais inventer un code de sortie, un nombre de tests ou un « PASS ».
- Si une commande ne peut pas être lancée (confirmation refusée, outil absent), l’écrire dans « Non testé ».
- Ne jamais afficher de secret ou de jeton : utiliser `[MASQUÉ]`.
- Ne pas relancer indéfiniment la même commande en échec : expliquer l’erreur et proposer une correction.
- Utiliser la compétence `revue-code` ou `revue-securite` si la vérification le demande.

## Format de sortie

```text
Vérifié localement :
- Build : commande — résultat
- Types : commande — résultat
- Lint : commande — résultat
- Tests : commande — résultat (nombre réel)
- Sécurité : contrôle effectué — résultat
- Diff : fichiers concernés — points vérifiés

Cible non testée :
- Ce qui n’a pas été exécuté et pourquoi

Verdict :
- Prêt / Prêt sous réserve / Non prêt — raison courte
```

Un rapport honnête avec une cible non testée vaut mieux qu’un faux « tout est vert ».
