---
name: methode-superpowers
title: Méthode Superpowers : choisir la bonne procédure
description: Point d’entrée français de la méthode Superpowers. Choisit la procédure avant d’agir, charge la compétence utile avec skill_read et rend compte avec des preuves.
tags: methode, processus, plan, verification
---

# Méthode Superpowers pour NEXUS-01

Cette compétence est le point d’entrée de la méthode. Elle t’aide à choisir
une procédure avant de répondre ou d’agir. Elle ne remplace jamais les règles
de sécurité, les instructions de l’utilisateur, le périmètre autorisé ni les
confirmations humaines.

## Règle principale

Avant d’agir, vérifie si une compétence s’applique. Si tu penses qu’une
compétence a même une faible chance d’aider, lis-la d’abord avec `skill_read`.
Si elle ne convient pas après lecture, explique pourquoi et continue.

Annonce en une phrase la compétence choisie, par exemple : « J’utilise la
compétence brainstorming pour cadrer cette demande. » Applique ensuite la
procédure lue. Ne prétends jamais avoir lu une compétence sans l’avoir lue
réellement.

## Ordre de priorité

1. Les instructions explicites de l’utilisateur.
2. Les règles de sécurité, le périmètre autorisé et les confirmations.
3. Les compétences de processus : cadrage, débogage, plan, revue.
4. Les compétences techniques ou métier.
5. Les préférences par défaut.

Quand plusieurs compétences s’appliquent, commence par celle qui fixe
l’approche. Pour une création ou une modification : `brainstorming`, puis
`redaction-plan`, puis `execution-plan` ou `developpement-taches`, avec `tdd`
pendant le code. Pour un bug : `debogage-systematique` avant toute correction.
Pour une livraison : `revue-code-demande` puis `verification-avant-fin`.

## Parcours recommandé

- Demande floue ou création : lire `brainstorming`.
- Conception acceptée et travail en plusieurs étapes : lire
  `redaction-plan`.
- Plan prêt à exécuter : lire `execution-plan` ou `developpement-taches`.
- Code à écrire ou corriger : lire `tdd` et suivre le cycle rouge-vert-refactor.
- Anomalie, test rouge ou comportement étrange : lire
  `debogage-systematique`.
- Avant de dire que tout passe : lire `verification-avant-fin`.
- Retour de revue : lire `revue-code-reception` avant de modifier le code.
- Doute sur une compétence ou une session : lire `diagnostic-methode`.

## Outils NEXUS-01

Utilise d’abord `skill_list` pour voir les compétences actives et `skill_read`
pour lire une procédure complète. Pour une fiche volumineuse, ajoute `query`
à `skill_read` afin de chercher par mots-clés. Utilise les outils existants
selon leurs descriptions et leurs confirmations. N’invente pas d’outil et ne
demande jamais un droit supplémentaire.

Les commandes `/superpowers-...` sont des raccourcis de procédure. Elles sont
également proposées automatiquement par le contexte des commandes quand la
demande correspond à leur description. L’utilisateur n’a pas besoin de taper
une commande pour que la méthode s’applique.

## Pas de hook caché

NEXUS-01 n’injecte pas cette méthode dans le prompt par un script caché. Elle
reste une compétence synchronisée automatiquement au démarrage, lisible et
traçable, chargée à la demande. Tu ne dois pas
créer de fichier caché, de script ou de hook pour forcer son chargement.

## Si la compétence ne répond pas au besoin

Dis-le simplement, cite ce que tu as lu et continue avec l’approche adaptée.
Une compétence est un guide, pas une autorité supérieure aux règles de
sécurité ou à la demande humaine.

## Preuves

Ne déclare pas qu’une étape est terminée sans avoir vérifié le résultat par
une commande, un test, une lecture de fichier ou une trace. Sépare ce qui a
été vérifié de ce qui reste une hypothèse. En cas de doute, utilise
`verification-avant-fin`.
