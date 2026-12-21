---
name: redaction-competences
title: Rédiger une compétence claire
description: Utiliser pour rédiger, relire ou raccourcir une compétence NEXUS : description qui déclenche au bon moment, étapes avec critères de fin vérifiables, référence chargée à la demande et texte sans phrase inutile.
tags: redaction, competence, revue, auto-evolution
related: audit-extension-externe
---

# Rédiger une compétence claire

Une compétence sert à rendre le travail prévisible. Le but n’est pas d’obtenir la même réponse à chaque fois, mais de faire suivre la même méthode. Chaque règle ci-dessous sert ce but.

## Quand l’utiliser

- Créer une compétence pour NEXUS.
- Relire une compétence existante, proposée par la revue des compétences ou par l’auto-évolution.
- Raccourcir une méthode devenue trop longue ou confuse.

Ne pas l’utiliser pour ajouter une autorisation ou un outil. Une compétence reste un texte de méthode, sans script.

## Écrire la description

La description est lue avant le corps pour choisir la compétence. Elle doit dire ce que fait la méthode et les situations qui la déclenchent.

- Commencer par le verbe ou le mot directeur le plus utile.
- Donner un déclencheur par branche réelle. Deux formulations qui décrivent la même branche sont une répétition : garder la plus claire.
- Ne pas répéter le titre ni recopier tout le corps.
- Rester dans la limite NEXUS de 300 caractères. Un bon signe : un lecteur peut décider en une lecture si la compétence s’applique.
- Vérifier que la description ne promet pas un résultat que la méthode ne peut pas vérifier.

## Séparer les étapes de la référence

Classer chaque contenu :

1. **Étape** : une action ordonnée dans le corps. Chaque étape se termine par un critère de fin vérifiable. « Tous les fichiers modifiés sont listés » est vérifiable ; « faire une liste correcte » ne l’est pas.
2. **Référence utile** : une règle, un seuil, une grille de contrôle consultée au besoin. Une liste de règles peut rester à plat, sans ordre imposé.
3. **Référence déportée** : un détail long qui ne sert qu’à certaines branches. Dans NEXUS, un fichier de compétence est autonome : mettre l’essentiel dans le corps, et placer le détail dans une autre compétence liée, une note projet ou un document lu à la demande avec `fs_read_text` ou `doc_search`.

Ne pas créer un lien vers un fichier absent. Chaque référence doit exister dans le dossier autorisé ou dans les compétences installées.

## Choisir la divulgation progressive

Le haut de la compétence doit rester lisible. Déplacer vers une référence ce qui n’est utile qu’à une branche ou après une étape. Inclure directement ce qui sert à toutes les exécutions.

Tester chaque coupe :

- **Par déclencheur** : créer une autre compétence quand un mot directeur distinct doit la déclencher seule.
- **Par séquence** : séparer des étapes suivantes quand leur lecture pousse à bâcler l’étape en cours.

Ne découper que si la coupe apporte un gain réel. Trop de petites compétences coûtent du temps de sélection et de la charge de contexte.

## Utiliser un mot directeur

Un mot directeur est un terme court et concret qui résume une idée déjà connue : « preuve », « borne », « écart », « brouillon ». Répété aux bons endroits, il remplace une longue périphrase et rend le contrôle plus net.

Chercher les définitions étalées sur plusieurs phrases, les triades répétées et les qualités reformulées. Les remplacer par un seul mot compris de tous, puis l’employer avec le même sens partout.

Un mot faible ne change pas le comportement. Si la compétence dit déjà « être prudent » et que l’agent l’est par défaut, écrire « vérifier chaque chemin » plutôt qu’ajouter un adjectif.

## Élaguer sans affaiblir

- Garder une seule source de vérité pour chaque règle. Si une règle est répétée, la garder à l’endroit où elle est appliquée et pointer vers elle ailleurs.
- Tester chaque phrase seule : change-t-elle le comportement ou la décision ? Si non, supprimer la phrase entière.
- Retirer les couches anciennes devenues fausses, les exemples qui ne servent plus et les restes de versions précédentes.
- Ne jamais retirer une règle de sécurité, un critère d’acceptation ou une limite au nom de la concision. Une phrase peut être utile même si elle paraît évidente.

## Grille de relecture

- [ ] Le nom respecte le format NEXUS : minuscules, chiffres, tirets, 48 caractères maximum.
- [ ] La description tient en 300 caractères et donne les déclencheurs réels.
- [ ] Le corps tient en 12 000 caractères et ne contient ni script, ni commande shell imposée, ni secret.
- [ ] Chaque étape a un critère de fin observable.
- [ ] Chaque référence interne existe ou est une compétence liée nommée.
- [ ] Les cas « ne pas utiliser » et les limites sont explicites.
- [ ] La sortie attendue est décrite, sans écriture automatique non demandée.
- [ ] Les mots directeurs sont employés avec un sens constant.
- [ ] Aucune phrase ne répète une autre règle sans raison.

## Sortie d’une revue

Présenter :

- **Constat** : problème précis, avec extrait ou étape concernée.
- **Effet** : déclenchement raté, fin prématurée, ambiguïté ou surcharge.
- **Correction proposée** : phrase ou structure de remplacement.
- **Version réécrite** : uniquement si elle est demandée ou utile à la revue.

Une compétence proposée par l’auto-évolution reste une proposition. La relire, l’améliorer ou la refuser sans écrire à sa place dans la mémoire.

## Limites

- La méthode améliore la clarté du texte, pas la vérité du contenu. Les faits, seuils et chemins doivent être vérifiés dans le projet.
- Les déclencheurs automatiques et le chargement des descriptions dépendent de l’hôte. NEXUS charge les compétences à la demande avec `skill_read`.
- Un texte plus court n’est pas meilleur s’il perd une sécurité ou un critère de vérification.
- Aucun test de déclenchement n’est garanti par cette seule relecture ; vérifier sur des tâches représentatives quand c’est possible.
