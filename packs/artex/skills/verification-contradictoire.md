---
name: verification-contradictoire
title: Vérification contradictoire : essayer de réfuter avant de conclure
description: À utiliser pour revoir une conclusion ou un constat de sécurité avant publication. Cherche les preuves manquantes, les faux positifs et les contrôles qui pourraient invalider le résultat.
tags: securite, revue, verification, faux-positif
---

# Vérification contradictoire

Une conclusion de sécurité solide doit résister à une tentative honnête de
réfutation. Utilise la revue croisée, le vérificateur de conclusions et les
outils de lecture locaux déjà présents. N’ajoute aucun outil agent.

## Contrôles

- La preuve existe-t-elle réellement et est-elle complète ?
- Le contrôle proposé vérifie-t-il vraiment la cause supposée ?
- Existe-t-il une protection avant ou après le point signalé ?
- La donnée testée est-elle autorisée et actuelle ?
- Le résultat est-il reproductible sans dégât ni accès non autorisé ?
- La gravité réelle correspond-elle à l’impact observé ?
- Un faux positif évident a-t-il été écarté ?

## Avocat du diable

Écris les deux versions : la plus forte défense du constat et la meilleure
objection contre lui. Si l’objection ne trouve pas de preuve contraire, baisse
la confiance. Si un constat repose seulement sur une apparence, reclasse-le en
hypothèse à vérifier.

## Livrable

Rends un verdict : confirmé, à vérifier ou écarté. Ajoute les preuves pour et
contre, la correction proposée et le test simple qui prouve la correction.
Ne conteste pas vertu sans preuve et ne présente pas une hypothèse comme un fait.
