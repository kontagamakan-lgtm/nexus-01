---
name: web-vitals-et-qualite
title: Web Vitals et qualité : vitesse réelle et erreurs sans fuite de secrets
description: À utiliser pour analyser les Web Vitals ou des erreurs JavaScript. Cadre LCP, INP, CLS, FCP et TTFB, sépare terrain et laboratoire et impose le masquage des données sensibles.
tags: umami, web-vitals, performance, erreurs
---

# Web Vitals, erreurs et qualité

Umami suit les Web Vitals mesurés sur les visites réelles et peut remonter des
erreurs JavaScript. Dans NEXUS-01, aucune sonde n’est injectée : utilise les
mesures disponibles dans les documents ou les outils locaux existants.

## Indicateurs

- LCP : délai d’affichage du plus grand élément visible. Sensible aux images,
  polices et délais initiaux.
- INP : délai de réponse aux interactions. Remplace le premier délai d’entrée
  comme indicateur principal de réactivité.
- CLS : déplacement inattendu de la mise en page, causé par des images sans
  dimensions, des publicités ou des polices chargées tard.
- FCP : premier rendu de contenu. Utile mais moins représentatif du ressenti.
- TTFB : délai avant le premier octet, utile pour séparer réseau et serveur.

Distingue mesure de terrain agrégée et test de laboratoire. Compare des
périodes et des pages comparables, avec les mêmes appareils ou une ventilation
claire. Un percentile élevé ne dit pas quelle personne a vécu l’attente.

## Erreurs et journaux

Si des erreurs sont fournies, regroupe-les par type, page, version et
environnement. Masque les courriels, jetons, identifiants de session et
paramètres d’URL sensibles. Ne recopie pas une pile d’appels contenant un
secret. Ne demande jamais d’activer une collecte, un replay ou un enregistreur
de clics. Les champs release, environnement et étiquettes servent à corréler
une régression, pas à identifier une personne.

## Livrable

Rends un tableau : indicateur ou erreur, page, période, valeur ou volume,
seuil ou tendance, preuve, cause probable et test de vérification. Ajoute les
limites : échantillon faible, appareils manquants et télémétrie absente.
