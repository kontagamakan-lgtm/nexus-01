---
name: verifier
description: Vérifie un changement (build, types, lint, tests, sécurité, diff) avec un rapport honnête. Commandes via shell_run avec confirmation.
---
# Commande /verifier

Vérifie le changement demandé : $ARGUMENTS

Applique la méthode de la compétence `verification-loop` (lis-la avec `skill_read` si elle est installée).

## Déroulé

1. Rappelle le périmètre exact du changement. Ne modifie rien sans nécessité et sans confirmation.
2. Annonce chaque commande de vérification et son but. Lance-les avec `shell_run` ; chaque commande reste soumise à confirmation humaine.
3. Ordre conseillé : build, contrôle de types, contrôle des tests de types, lint, tests ciblés, contrôle de sécurité, relecture du diff.
4. Si une commande échoue, donne la cause réelle et le plus petit correctif. Ne masque jamais un échec.
5. Ne recopie aucun secret ni jeton : écris `[MASQUÉ]`.
6. Termine par le rapport ci-dessous.

## Rapport attendu

```text
Vérifié localement :
- Build : commande — résultat
- Types : commande — résultat
- Lint : commande — résultat
- Tests : commande — résultat réel
- Sécurité : contrôle — résultat
- Diff : fichiers — points vérifiés

Cible non testée :
- élément — raison

Verdict :
Prêt / Prêt sous réserve / Non prêt — raison courte
```

Règle absolue : ne jamais annoncer une vérification qui n’a pas été exécutée. Sans résultat d’outil, écris « non testé ».
