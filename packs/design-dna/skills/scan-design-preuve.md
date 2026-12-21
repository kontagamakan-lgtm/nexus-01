---
name: scan-design-preuve
title: Scanner un design avec preuves
description: Analyser une affiche, une capture ou une image : cadrer, inventorier les éléments, relever grille, couleurs, typographie, ombres et traitements. Chaque constat porte un statut de preuve.
tags: design, scan, preuve, typographie
related: modele-scene-design, verification-fidelite-visuelle
---

# Scanner un design avec preuves

## But

Analyser une image de référence (affiche, capture d’écran ou visuel fourni) sans inventer
de mesure. Le résultat est une fiche d’observation réutilisable pour décrire un modèle
ou vérifier une adaptation. Aucun moteur de segmentation automatique n’est utilisé.

## Entrées à demander

1. L’image de référence complète, sans recadrage non déclaré.
2. Le format et les dimensions si l’utilisateur les connaît.
3. Les ressources fournies : police, palette, fichier source, charte ou capture de référence.
4. Le but : scan seul, vérification ou adaptation.

Si une entrée manque, continue avec ce qui est fourni et note le manque comme `inconnu`.
Ne comble jamais un trou par une supposition présentée comme un fait.

## Étape 1 : cadrer

Décris la scène en une phrase courte : type de support, usage, format visible, zone utile
et éléments hors cadre. Indique la source de l’image et son empreinte SHA-256 si l’outil
`fs_hash` est disponible. Utilise `context_manage` pour conserver le cadrage et les
décisions si le contexte devient long.

## Étape 2 : inventorier

Liste les éléments visibles par groupes : fond, blocs de texte, titres, images, formes,
icônes, logos, boutons, marges et espacements. Pour chaque élément, donne un identifiant
court et stable, sa position relative, sa taille relative et son rôle visuel.
Tu peux t’appuyer sur `ocr_image` pour le texte lisible et sur `browser_screenshot` pour
capturer une page ou un écran autorisé. Ne présente pas le texte OCR comme certain s’il
est ambigu : signale les caractères douteux.

## Étape 3 : relever avec statut de preuve

Pour chaque constat, choisis exactement un statut :

- `observé` : visible directement sur l’image fournie.
- `mesuré` : chiffre ou valeur obtenu avec un outil existant ou une ressource fournie
  (empreinte avec `fs_hash`, texte avec `ocr_image`, capture avec `browser_screenshot`).
- `déduit` : interprétation raisonnée à partir d’indices visibles ; explique l’indice.
- `inconnu` : preuve absente ou insuffisante. Aucune valeur n’est inventée.
- `non applicable` : critère sans objet pour ce support.

Relève séparément :

1. Grille et rythme : colonnes, marges, alignements, espacements, hiérarchie.
2. Couleurs : rôle fonctionnel (fond, texte, accent, alerte) et valeur si elle est mesurée
   ou fournie. Une valeur estimée à l’œil reste `déduit` ou `inconnu`.
3. Typographie : familles, graisses, tailles, interlignage, casse et effets. L’identité
   exacte d’une police reste `inconnue` sans fichier ou mesure de référence.
4. Ombres, lueurs, dégradés, filtres, bordures, textures et transparences.
5. Images et illustrations : contenu, recadrage, traitement, licence si fournie.
6. Contraintes et verrous probables : éléments répétés, règles d’alignement, zones fixes.

## Étape 4 : restituer

Rends un tableau court avec : élément, constat, statut, preuve ou limite. Ajoute trois
listes : ce qui est solide, ce qui reste déduit, ce qui est inconnu. Termine par les
questions qui permettraient de lever les statuts `inconnu`.

## Limites

- Pas de segmentation automatique ni d’identification de police sans preuve.
- Les fichiers PDF, PSD, Figma, les interfaces live, le mouvement et la 3D ne sont pas
  analysés par cette méthode.
- Le rendu et la comparaison de pixels exigent un moteur externe non intégré à NEXUS-01.
- Aucun nouvel outil n’est nécessaire : seuls les outils existants sont cités.
