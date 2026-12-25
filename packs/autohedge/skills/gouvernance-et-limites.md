---
name: gouvernance-et-limites
title: Gouvernance et limites : aucun pilote automatique, un humain décide
description: À utiliser pour encadrer une analyse ou une simulation de marché. Définit les limites de perte, l’approbation humaine, le bouton d’arrêt, la journalisation et la séparation des rôles, sans autonomie ni exécution.
tags: autohedge, gouvernance, limites, audit, humain
---

# Gouvernance et limites

Le discours de trading autonome d’AutoHedge est retiré. Ce qui reste est une
gouvernance utile : des limites écrites, une séparation des rôles, une trace
des décisions et un arrêt possible à tout moment. Dans NEXUS-01, l’humain
garde toujours la décision.

## Règles de base

1. **Simulation par défaut** : toute analyse est une simulation papier. Aucun
   outil ne passe d’ordre, ne signe de transaction ni ne gère de portefeuille.
2. **Approbation humaine** : l’utilisateur relit la thèse, le risque et la
   fiche d’ordre papier. Aucun enchaînement automatique de plusieurs étapes
   sans accord explicite.
3. **Séparation des rôles** : la personne ou l’étape qui propose la thèse ne
   doit pas être la seule à valider le risque. L’étape de contradiction est
   obligatoire avant une décision simulée importante.
4. **Limites écrites** : perte maximale par idée, par jour et sur la période,
   exposition maximale par actif et par groupe corrélé, nombre maximal de
   décisions simulées. Ces valeurs sont fixées par l’utilisateur, pas par
   l’agent.
5. **Bouton d’arrêt** : condition claire pour suspendre la simulation :
   drawdown atteint, données devenues douteuses, thèse invalidée, anomalie de
   prix, erreur de journal. L’arrêt n’est pas une punition ; c’est une règle.
6. **Traçabilité** : version de la thèse, source des données, date, décision,
   raison, résultat simulé et erreur éventuelle. Ne pas modifier une entrée
   passée ; ajouter une correction datée.
7. **Droits inchangés** : le pack n’ajoute aucun outil, onglet, scénario,
   secret, accès réseau ou droit. Les confirmations et le HITL existants
   restent en place.
8. **Auto-évolution préservée** : la source `autohedge` est distincte. Import
   manuel, manifeste vérifié, aucune écriture dans les règles ou la mémoire
   d’auto-évolution.

## Points de contrôle

- Qui propose, qui contredit, qui valide ? Si une seule étape fait tout,
  signaler le conflit de rôles.
- Les limites sont-elles chiffrées et datées, ou seulement évoquées ?
- Que se passe-t-il si les données s’arrêtent ou si le prix saute ?
- Une décision passée peut-elle être expliquée à partir du journal seul ?
- Un secret a-t-il été collé dans la conversation ou un fichier ? Ne pas le
  répéter ; recommander sa rotation par les moyens habituels de l’utilisateur.

## Sortie attendue

Charte courte adaptée à la demande : rôles, limites, conditions d’arrêt,
preuves conservées et risques ouverts. Rappeler que ce cadre réduit des
risques mais ne supprime pas les pertes possibles, et qu’il ne constitue pas
un conseil financier.
