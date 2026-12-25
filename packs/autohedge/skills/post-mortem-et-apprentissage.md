---
name: post-mortem-et-apprentissage
title: Post-mortem et apprentissage : séparer le processus du résultat
description: À utiliser après une décision simulée, une erreur ou une série de résultats. Compare le plan aux faits, classe les erreurs, évite l’overfitting et propose une règle à tester sans réécrire l’historique.
tags: autohedge, post-mortem, apprentissage, erreurs, journal
---

# Post-mortem et apprentissage

Un résultat gagnant ne prouve pas que la décision était bonne, et une perte
ne prouve pas qu’elle était mauvaise. Cette fiche reprend l’idée de revue
structurée d’AutoHedge pour tirer une leçon utilisable d’une décision
simulée, sans transformer un petit échantillon en certitude.

## Comparer le plan aux faits

1. **Relire la décision d’origine** : thèse, scénarios, invalidation, taille,
   coûts, conditions d’arrêt et date. Utiliser la version archivée, pas le
   souvenir actuel.
2. **Décrire ce qui s’est passé** : prix, volume, liquidité, actualité, délai,
   coûts réels ou simulés. Sourcer et dater chaque fait.
3. **Mesurer l’écart** : le plan a-t-il été suivi ? La sortie a-t-elle eu lieu
   pour la raison prévue ou pour une autre ? Le résultat est-il supérieur ou
   inférieur au scénario central ?
4. **Séparer chance et compétence** : sur un seul trade, on ne peut pas
   conclure. Regarder des séries de décisions comparables et des périodes
   différentes avant de dire qu’une règle fonctionne.

## Classer l’erreur

- **Donnée** : mauvaise source, date, unité, actif ou trou non vu.
- **Thèse** : mécanisme faux, catalyseur non vérifié, scénario trop étroit.
- **Risque** : taille trop grande, corrélation oubliée, perte stressée absente.
- **Exécution** : ordre mal décrit, prix de référence périmé, coûts oubliés.
- **Processus** : limite non écrite, contrôle sauté, source unique acceptée.
- **Comportement** : après coup, on déplace le stop ou on change le récit.
  Signaler ces dérives sans juger la personne.

## Leçon et prochaine règle

Formuler une seule amélioration testable, par exemple : « ajouter un contrôle
de liquidité avant toute taille » ou « exiger une seconde source pour chaque
catalyseur ». Préciser comment on saura si elle aide, sur quelle période et
avec quelles données. Ne pas modifier plusieurs règles à la fois, sinon on ne
sait pas laquelle produit l’effet.

## Garde-fous

- Ne pas réécrire le journal pour qu’il paraisse meilleur.
- Ne pas généraliser depuis quelques décisions.
- Ne pas augmenter la taille parce qu’une série est gagnante.
- Ne pas transformer une corrélation observée en causalité.

## Sortie attendue

Rapport court : décision d’origine, faits, écart, erreurs classées,
responsabilité du processus, leçon unique, test proposé et limites. Rappeler
que les performances passées, même simulées, ne garantissent pas les
résultats futurs.
