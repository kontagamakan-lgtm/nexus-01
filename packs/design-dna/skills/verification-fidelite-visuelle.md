---
name: verification-fidelite-visuelle
title: Vérifier la fidélité visuelle
description: Séparer cinq niveaux de preuve : identité des octets, identité des pixels, reconstruction éditable, fidélité d’adaptation et fidélité du message, avec pass, fail, unknown et incomplete.
tags: design, verification, preuve, fidelite
related: scan-design-preuve, adaptation-sans-derive
---

# Vérifier la fidélité visuelle

## But

Éviter de confondre quatre choses différentes : un fichier identique, des pixels
identiques, un modèle éditable fidèle et un message conservé. Complète les compétences
`preuves-execution` et `conclusion-verifier` sans les remplacer.

## Les cinq niveaux de preuve

Évalue chaque niveau séparément. Un niveau ne prouve jamais le suivant.

### 1. Identité des octets

Question : le fichier comparé est-il exactement le même fichier ?
Preuve : empreinte SHA-256 avec l’outil `fs_hash` ou empreinte fournie.
Statut `pass` si les empreintes valident la même référence ; `fail` si elles diffèrent ;
`unknown` si l’une manque ; `incomplete` si la comparaison est partielle.

### 2. Identité des pixels

Question : les pixels décodés sont-ils identiques ?
Preuve : comparaison pixel par pixel par un moteur de rendu ou d’image externe.
Sans cette mesure, le statut est `unknown` ou `incomplete`. Il n’est jamais `pass` sur
une simple impression visuelle. Un indice de similarité comme SSIM n’est pas une
identité des pixels : s’il est fourni, cite-le comme mesure distincte et garde le
niveau pixel à son statut réel.

### 3. Reconstruction éditable

Question : le modèle décrit-il fidèlement la référence et reste-t-il modifiable ?
Preuve : comparaison du canvas, des nœuds, textes, rôles de couleurs, polices, images,
contraintes et verrous avec la fiche de scan.
Statut `pass` si les champs vérifiables correspondent et que les preuves sont citées ;
`fail` si un champ structurant diffère ; `unknown` si la comparaison n’a pas été faite ;
`incomplete` si une partie seulement est vérifiée.

### 4. Fidélité d’adaptation

Question : seules les modifications demandées ont-elles été faites ?
Preuve : liste des changements demandés comparée au modèle avant et après, avec les
verrous respectés. Statut `pass` si tout le reste est inchangé et vérifié ; `fail` si
un élément non demandé a bougé ; `unknown` sans comparaison ; `incomplete` si certains
verrous ou changements n’ont pas été contrôlés.

### 5. Fidélité du message

Question : le sens, la hiérarchie et l’objectif du visuel sont-ils conservés ?
Preuve : critères explicites validés par une personne ou une checklist fournie :
message principal, ordre de lecture, lisibilité, appel à l’action, ton.
Statut `pass` si les critères sont validés ; `fail` si le message change ; `unknown`
si les critères manquent ; `incomplete` si la revue est partielle.

## Règles de conclusion

1. Rends un tableau : niveau, preuve utilisée, statut, limite.
2. Choisis un seul statut par niveau : `pass`, `fail`, `unknown` ou `incomplete`.
3. Un `fail` à un niveau requis empêche une conclusion globale positive.
4. `unknown` signifie absence de preuve, pas réussite. `incomplete` signifie contrôle
   partiel, pas échec automatique.
5. N’additionne pas les niveaux en un score unique trompeur.
6. Si un niveau dépend d’un moteur externe absent, écris-le clairement.

## Limites

NEXUS-01 n’intègre ni moteur de rendu, ni comparaison de pixels, ni calcul SSIM, ni
export SVG. Un adaptateur externe optionnel existe dans `tools/design-dna-engine/` :
Python, Pillow, numpy et Chromium/Playwright, hors Electron, jamais installé ni lancé
par le noyau. Une personne peut l’exécuter pour mesurer, comparer les pixels, rendre
un PNG ou créer un bundle `.dnab` non chiffré. Si l’utilisateur fournit ces mesures,
cite la commande et la version ; sinon garde le statut `unknown` ou `incomplete`.
Aucun nouvel outil agent n’est créé.
