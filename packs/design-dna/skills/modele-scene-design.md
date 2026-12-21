---
name: modele-scene-design
title: Décrire un modèle de scène de design
description: Décrire un design comme un modèle éditable : canvas, nœuds, rôles de couleurs, polices, images, contraintes, verrous, provenance et passeport. Sans moteur de rendu.
tags: design, modele, canvas, provenance
related: scan-design-preuve, cycle-vie-modele-design
---

# Décrire un modèle de scène de design

## But

Transformer des observations en modèle éditable et lisible. Le modèle est un document
de travail : il décrit la structure et les décisions, pas des pixels rendus. Il peut être
écrit comme note Obsidian ou comme artefact chiffré NEXUS-01. Ce n’est pas un moteur
de rendu et aucune preuve n’est inventée.

## Structure du modèle

### 1. Canvas

Décris le support : nom, unité, dimensions si mesurées ou fournies, orientation, fond,
zone utile, marges et zone de sécurité. Si une dimension est inconnue, écris `inconnu`
et n’invente pas de valeur en pixels.

### 2. Nœuds

Chaque élément reçoit un identifiant stable, par exemple `titre-principal` ou
`bloc-image-1`, avec :

- type : texte, forme, image, groupe ou fond ;
- parent ou groupe ;
- position et taille relatives, ou valeurs mesurées si disponibles ;
- contenu pour un texte, source pour une image ;
- état : présent, masqué ou à confirmer.

### 3. Rôles de couleurs

Nomme les couleurs par leur fonction, pas seulement par teinte : fond, surface, texte
principal, texte secondaire, accent, bordure, alerte, succès. Donne une valeur seulement
si elle est mesurée ou fournie, avec le statut `mesuré`, `déduit` ou `inconnu`. Ne
présente jamais un code hexadécimal estimé comme une mesure.

### 4. Polices et typographie

Pour chaque style, note la famille, la graisse, la taille, l’interlignage, l’approche,
la casse et les effets. Rappelle le statut de preuve. Une police dont le fichier ou la
mesure manque reste `inconnue`. Ne remplace pas une police inconnue par une police
similaire sans le déclarer comme choix d’adaptation.

### 5. Images et ressources

Pour chaque image : rôle, source fournie, licence connue, recadrage, traitement et
empreinte SHA-256 si l’outil `fs_hash` est disponible. Si la licence est inconnue,
marque-la comme limite avant toute réutilisation.

### 6. Contraintes

Écris les règles utiles : alignements, grille, marges minimales, hiérarchie des titres,
contraste visé, longueur maximale d’un texte, ordre de lecture et règles de répétition.
Sépare les contraintes observées des contraintes proposées.

### 7. Verrous

Un verrou protège un élément pendant une adaptation : contenu, position, taille, couleur,
police, image ou structure. Chaque verrou indique ce qui est figé, pourquoi et qui l’a
demandé. Un élément verrouillé ne change pas sans décision humaine explicite.

### 8. Provenance

Note l’origine : image de référence, date, auteur de la demande, ressources fournies,
outils utilisés (`ocr_image`, `browser_screenshot`, `fs_hash`, `context_manage`) et
niveau de confiance. Toute reprise doit pouvoir remonter à la source.

### 9. Passeport du modèle

Ajoute un en-tête de passeport : identifiant, version, propriétaire, date, statut de
maturité, portée, licence, limites connues, preuves disponibles et règle de rendu
épinglée si elle existe. Le détail du cycle de vie est dans `cycle-vie-modele-design`.

## Règles de travail

1. Utilise des identifiants stables et des listes faciles à comparer.
2. Sépare toujours `observé`, `mesuré`, `déduit`, `inconnu` et `non applicable`.
3. Décris ce qui est modifiable et ce qui est verrouillé.
4. Ne crée aucun fichier ni modification automatique : propose le modèle à l’utilisateur.
5. Dans le noyau, ne prétends pas produire un rendu, un export propriétaire ou un
   bundle binaire. Tu peux décrire le modèle JSON attendu par l’adaptateur externe
   optionnel, à condition de préciser qu’il n’est ni lancé ni intégré par NEXUS-01.

## Limites

Pas de moteur de rendu dans NEXUS-01, pas de conversion PDF, PSD ou Figma. Un
adaptateur externe optionnel (`tools/design-dna-engine/`, hors Electron) peut exporter
un SVG, rendre un PNG avec Chromium/Playwright et produire un bundle `.dnab` non
chiffré. Il reste opt-in et lancé uniquement par une personne.
