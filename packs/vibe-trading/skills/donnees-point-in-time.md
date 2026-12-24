---
name: donnees-point-in-time
title: Données point-in-time : source, date de publication et calendrier
description: À utiliser avant un calcul de marché ou fondamental. Contrôle identifiant, devise, fuseau, calendrier, ajustements, date de publication, données manquantes et provenance locale.
tags: vibe-trading, donnees, point-in-time, calendrier, provenance
---

# Données point-in-time

Cette fiche adapte la discipline de données de Vibe-Trading. Une donnée n’est
utilisable à une date que si elle était réellement disponible à cette date.
Aucune source externe n’est appelée : utiliser les fichiers et exports fournis.

## Contrôles d’identité

- Symbole exact, place, type d’instrument, contrat ou ISIN, devise de cotation
  et devise de règlement.
- Fuseau horaire et heure de clôture. Ne pas comparer deux marchés sans
  aligner les dates réelles.
- Calendrier de bourse : week-ends, jours fériés, séances courtes, suspensions.
- Unités : actions ou lots, prix en devise, millions ou milliards, points de
  base ou pourcentage.

## Prix et fondamentaux

Pour les prix : ouvert, haut, bas, clôture, volume, ajustements pour splits et
dividendes, et utilisation ou non de clôtures ajustées. Ne pas mélanger une
série ajustée et une série brute. Vérifier les valeurs non positives, les
doublons et les trous.

Pour les fondamentaux : utiliser la date de publication ou de dépôt, pas la
date de fin de période. Un résultat trimestriel publié en février n’était pas
connu en décembre. Signaler les retraitements ultérieurs et éviter de les
utiliser pour une décision passée. Vérifier les exercices décalés.

## Manques et repli

Signaler les données manquantes, les actifs disparus ou introduits et le biais
de survivance. Si une source de repli est utilisée, la nommer, expliquer
pourquoi et vérifier sa cohérence avec la source principale. Ne jamais
présenter une valeur synthétique, comblée ou extrapolée comme une observation
réelle.

## Sortie attendue

Fiche de provenance : fichier, source, période, fréquence, fuseau, devise,
ajustements, contrôles effectués, anomalies, dates de publication et limites.
Si une qualité est insuffisante pour le calcul demandé, écrire « calcul non
fiable » et expliquer pourquoi.
