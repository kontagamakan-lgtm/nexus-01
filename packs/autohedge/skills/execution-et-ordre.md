---
name: execution-et-ordre
title: Exécution et ordre papier : types, niveaux, coûts et pièges
description: À utiliser pour préparer une fiche d’ordre simulé. Décrit type d’ordre, quantité, entrée, stop, objectif, durée, slippage et frais, avec une liste de contrôles, sans router ni exécuter aucun ordre.
tags: autohedge, execution, ordre, simulation, slippage
---

# Exécution et ordre papier

AutoHedge produit des ordres structurés avant exécution. Dans NEXUS-01, cette
étape s’arrête à une fiche papier prête à relire. Aucun ordre n’est envoyé,
routé, modifié ou annulé. Aucune connexion à une bourse n’est créée.

## Fiche d’ordre papier

Pour une simulation, décrire :

1. **Actif et marché** : symbole, place ou réseau, devise, identifiant exact
   (code ou adresse de contrat si fourni). Vérifier qu’il n’y a pas d’ambiguïté
   de nom.
2. **Sens simulé** : hausse ou baisse, ou position neutre. Expliquer le lien
   avec la thèse. Ce n’est pas une recommandation.
3. **Quantité indicative** : issue de la fiche de risque, avec unité et
   arrondi. Si le risque n’est pas chiffré, écrire « quantité non calculée ».
4. **Entrée de référence** : zone ou prix issu d’une donnée datée. Préciser
   s’il s’agit d’un dernier prix, d’un milieu de fourchette ou d’un niveau.
5. **Invalidation et stop** : niveau qui rend la thèse fausse, distance en
   pourcentage, perte simulée correspondante. Rappeler qu’un stop n’est pas
   garanti en cas de gap ou de liquidité faible.
6. **Objectif et ratio risque/rendement** : objectif fondé sur un scénario,
   ratio calculé, frais déduits. Ne pas présenter le ratio comme une
   probabilité de réussite.
7. **Type d’ordre** : marché, limite, stop ou stop-limite. Expliquer le
   compromis : le marché privilégie l’exécution mais subit le prix ; la limite
   maîtrise le prix mais peut ne pas être exécutée ; le stop déclenché devient
   souvent un ordre au marché avec slippage.
8. **Durée** : date et heure de début, de fin ou de révision, fuseau horaire.
   Les durées de type journée, à révocation ou immédiate doivent être
   expliquées avec leurs conséquences, pas copiées comme un réglage.
9. **Coûts** : commission, frais de financement éventuels, slippage estimé,
   impact de liquidité, taxes. Un plan sans coûts est incomplet.
10. **Conditions d’annulation** : donnée nouvelle, invalidation, thèse
    périmée, liquidité dégradée, écart de prix trop important.

## Contrôles avant validation humaine

- Vérifier le sens, l’unité, la devise et le nombre de zéros. Les erreurs de
  virgule sont plus fréquentes que les erreurs de stratégie.
- Comparer le prix de référence à la date de la donnée. Pas de prix ancien
  utilisé comme prix actuel.
- Vérifier que la perte stressée reste dans la limite fixée par l’utilisateur.
- Vérifier qu’aucun ordre réel n’est rédigé sous forme de consigne exécutable.
- Ajouter une mention visible : « Simulation uniquement, aucun ordre réel ».

## Sortie attendue

Une fiche lisible avec tous les champs, les hypothèses, les coûts, les
conditions d’annulation et une liste de contrôles cochée ou signalée. Finir
par : « À relire par un humain ; NEXUS-01 n’exécute pas d’ordre et ne fournit
pas de conseil financier ».
