---
name: compte-miroir
title: Compte miroir : extraire une règle d’un journal et la suivre en papier
description: À utiliser pour transformer un journal de transactions fourni en règle personnelle, la tester sur l’historique puis la suivre en simulation. Sépare réel et simulé, sans courtier ni ordre.
tags: vibe-trading, compte-miroir, journal, simulation, strategie
---

# Compte miroir

Cette fiche adapte le compte miroir de Vibe-Trading. Le but est de comprendre
une discipline personnelle à partir de transactions passées, puis de la
tester sans toucher à un compte réel. Aucun courtier n’est connecté et aucun
ordre n’est passé.

## 1. Préparer le journal

Demander un export complet, gains et pertes compris, avec dates, sens,
quantités, prix, frais et devise. Vérifier les champs manquants, les
opérations annulées, les splits, les dividendes et les transferts. Pour un
journal multidevise, garder chaque devise séparée et ne jamais additionner des
montants de devises différentes sans taux fourni.

Utiliser une convention explicite pour les aller-retours (par exemple premier
entré, premier sorti). Ne pas compter les positions encore ouvertes dans le
taux de réussite des opérations clôturées. Ne pas compter deux fois les frais
ni déduire un dividende déjà net de frais.

## 2. Extraire une règle testable

Décrire la règle avec des conditions vérifiables : type de setup, filtre,
entrée, sortie, durée, taille, limite de perte. Séparer ce qui est appris du
journal de ce qui est une hypothèse ajoutée. Ne pas transformer une
coïncidence en règle : vérifier sur plusieurs périodes et actifs.

## 3. Valider puis suivre

Tester la règle sur l’historique avec les coûts et les contraintes de
liquidité. Figer la version testée, puis ouvrir un suivi papier séparé. Pour
comparer le réel et le papier, n’utiliser que les dates de clôture communes
après l’activation du suivi. Ne pas attribuer au papier un résultat antérieur
à son ouverture.

Séparer les apports et retraits des performances. Si une donnée manque ou si
la correspondance entre le journal et le portefeuille casse, arrêter la
comparaison et le signaler. Ne pas deviner les chiffres manquants.

## Sortie attendue

Tableau : règle extraite, période, nombre d’opérations, résultat après frais,
limites, données manquantes, statut du suivi papier. Mention : « simulation
uniquement, pas un conseil financier ».
