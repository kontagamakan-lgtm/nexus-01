---
name: plan-trading
title: Plan de trading : faits observés, niveaux dérivés et liste de contrôle
description: À utiliser pour créer, relire ou mettre à jour un plan hebdomadaire ou une liste de décisions simulées. Sépare les prix observés datés des niveaux dérivés et évite toute exécution réelle.
tags: vibe-trading, plan, trading, niveaux, simulation
---

# Plan de trading

Cette fiche adapte les plans et listes de suivi de Vibe-Trading. Un plan n’est
pas une prédiction : c’est une liste de conditions préparée à l’avance pour
réduire la improvisation. Dans NEXUS-01, tout plan reste simulé ou conceptuel.

## Règle des niveaux

1. Lire d’abord le fichier source ou la note existante. Ne pas inventer un prix
   déjà inscrit.
2. Pour chaque symbole dont un prix, un gain ou un niveau est cité, utiliser
   un prix observé fourni pour ce symbole et cette date. Un prix repris d’un
   ancien plan n’est pas une observation actuelle.
3. Rattacher chaque chiffre à : symbole exact, place ou marché, devise, date et
   source. Vérifier les zéros, les fractions d’action et les unités.
4. Marquer clairement **observé** (prix fourni et daté) et **dérivé**
   (niveau calculé à partir d’une règle) ou **prospectif** (déclencheur futur).
   Ne jamais présenter un stop ou un objectif comme un prix observé.
5. Si un prix manque ou est trop ancien, écrire « non calculé » ou « à
   rafraîchir ». Ne pas utiliser de prix de repli.

## Structure du plan

- Période, objectif de suivi, devise et niveau de risque accepté par
  l’utilisateur.
- Pour chaque actif : thèse liée, biais simulé, zone d’entrée éventuelle,
  condition d’invalidation, objectif éventuel, horizon, taille indicative
  encadrée par la perte maximale, coûts estimés et liquidité.
- Conditions d’annulation : données manquantes, événement non prévu, écart de
  prix anormal, thèse invalidée.
- Liste de tâches : ce qui est vérifié, ce qui reste à vérifier, ce qui ne doit
  pas être fait.
- Journal des modifications : date, raison, avant/après, sans effacer
  l’historique.

## Contrôles avant de conclure

- Le plan sépare-t-il le fait, l’hypothèse et le niveau calculé ?
- Les limites de perte sont-elles fixées par l’utilisateur, pas par l’agent ?
- Une donnée périmée peut-elle déclencher une action par erreur ?
- Le plan évite-t-il le levier, la moyenne à la baisse automatique et tout
  ordre réel ?

## Sortie attendue

Plan lisible avec tableau des niveaux observés et dérivés, conditions
d’invalidation, tâches, inconnues et prochaine revue. Mention en tête :
« Plan simulé, aucun ordre réel ». Rappeler qu’il s’agit d’une aide à la
réflexion, pas d’un conseil financier.
