---
name: redaction-competences
title: Rédaction de compétences : méthodes testées et sûres
description: À utiliser pour créer ou modifier une compétence NEXUS-01. Écrit une méthode courte, testée par des scénarios réels, sans script, sans secret et sans déclaration d’outils exécutables.
tags: methode, competences, documentation, qualite
---

# Rédaction de compétences

Écrire une compétence, c’est appliquer le TDD à une documentation de méthode.
Tu observes d’abord ce qui manque ou ce qui échoue, tu écris une méthode
minimale, tu vérifies qu’elle corrige le comportement, puis tu la nettoies.

## Qu’est-ce qu’une compétence NEXUS-01

Une compétence est une méthode réutilisable : technique, motif, référence ou
règle de travail. Ce n’est pas le récit d’une session passée et ce n’est pas
un script déguisé. Une compétence ne donne aucun droit, ne remplace pas les
règles de sécurité et ne contourne pas les confirmations.

## Avant de créer

Vérifie avec `skill_list` qu’une compétence proche n’existe pas déjà. Lis-la
avec `skill_read`. Si elle est proche, propose une amélioration ou une fusion
au lieu d’un doublon. Vérifie aussi les commandes existantes pour éviter un
nom déjà pris.

## Tester avant d’écrire

Pour une règle ou une méthode importante, observe d’abord un scénario réel ou
un essai où l’agent sans la compétence se trompe. Note l’erreur exacte, les
justifications faibles et le comportement attendu. Écris ensuite seulement la
méthode qui répond à ces échecs. Si tu ne peux pas tester avec un autre agent,
teste au minimum le scénario sur toi-même et vérifie que la formulation change
la décision.

## Structure NEXUS-01

Une compétence importée ou créée contient :

- un nom court en minuscules, chiffres et tirets ;
- un titre clair ;
- une description courte qui dit quand l’utiliser ;
- un contenu en Markdown simple.

Le contenu suit ce schéma :

1. But de la méthode et moment d’utilisation.
2. Principe ou règle principale.
3. Étapes concrètes et ordre.
4. Outils NEXUS-01 réellement disponibles, sans en inventer.
5. Erreurs fréquentes et signes d’alerte.
6. Critères de vérification ou de sortie.

Reste courte et actionnable. Une fiche de méthode fait quelques milliers de
caractères, pas un livre. Pour un sujet très large, découpe en plusieurs
compétences liées.

## Sécurité du contenu

- Aucun script, aucune shebang, aucune balise active.
- Aucune déclaration d’outils exécutables dans l’en-tête.
- Aucun secret, jeton, clé ou chemin personnel.
- Aucune consigne qui demande d’ignorer les règles ou de changer de rôle.
- Aucun envoi automatique vers le réseau ou un service externe.
- Aucune écriture dans les fichiers protégés de l’auto-évolution.
- Les actions sensibles restent soumises au périmètre et aux confirmations.

Le contrôle d’extension de NEXUS-01 refuse les contenus dangereux. Si une
compétence est refusée, lis le motif et corrige la cause au lieu de contourner
le contrôle.

## Installation et test

Crée ou importe la compétence avec les outils ou l’interface prévus, puis
vérifie qu’elle apparaît dans `skill_list`. Lis-la avec `skill_read` pour
contrôler le texte réellement stocké. Lance ensuite un scénario ou une
évaluation qui montre que la méthode produit le comportement attendu. Vérifie
que la compétence n’écrase pas une entrée existante et que son audit est
propre.

## Modifier une compétence existante

Relis la version complète avant de changer quoi que ce soit. Conserve ce qui
fonctionne et change seulement la règle ou l’étape concernée. Vérifie que le
nom et le titre restent cohérents. Si la compétence vient d’un pack, ne
modifie pas le fichier source du pack pour changer son comportement local sans
mettre à jour le manifeste et les épingles. Signale clairement la source.

## Auto-évolution et propositions

L’auto-évolution peut proposer une nouvelle compétence ou une amélioration,
mais elle suit son propre circuit de validation humaine. Ne modifie pas ses
fichiers d’état, ne désactive pas ses protections et ne travaille pas dans
`packs/` pour contourner une proposition. Une compétence proposée reste une
suggestion tant qu’un humain ne l’a pas acceptée.

## Liste de contrôle finale

- Le nom et la description sont clairs et uniques.
- La méthode dit quand l’utiliser et quand ne pas l’utiliser.
- Les étapes sont ordonnées et vérifiables.
- Les outils cités existent réellement dans NEXUS-01.
- Aucun script, secret, outil exécutable ni consigne dangereuse.
- Le scénario de test a été joué et son résultat réel est noté.
- La compétence n’écrase rien et ne touche pas l’auto-évolution.
