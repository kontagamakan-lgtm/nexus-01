---
name: adaptation-sans-derive
title: Adapter sans dérive
description: Modifier seulement ce qui est demandé : changer un texte, une couleur, une image, déplacer, verrouiller, conserver le reste, signaler un conflit et revenir en arrière.
tags: design, adaptation, verrou, conflit
related: modele-scene-design, verification-fidelite-visuelle
---

# Adapter sans dérive

## But

Guider une modification contrôlée d’un document, d’un écran ou d’une maquette. La
méthode s’applique au modèle éditable et à la copie de travail. Elle ne déclenche
aucune opération automatique sur les fichiers ou l’interface.

## Étape 1 : figer la référence

Avant toute modification, note le modèle de départ : identifiant, version, empreinte
si disponible, date, image de référence et liste des verrous. Conserve l’original
intact. Si la référence manque, demande-la avant d’adapter.

## Étape 2 : traduire la demande

Transforme la demande en liste fermée de changements. Pour chacun, précise :

- la cible exacte : texte, couleur, image, position, taille ou structure ;
- la valeur demandée ou la ressource fournie ;
- le périmètre : élément seul, groupe ou ensemble ;
- le critère de réussite observable.

Tout ce qui n’est pas dans cette liste est hors périmètre et doit rester inchangé.

## Étape 3 : verrouiller le reste

Verrouille explicitement les éléments qui ne doivent pas bouger : textes non concernés,
couleurs de marque, polices, images, grille, marges, positions et ordre de lecture.
Un verrou est une décision documentée, pas une supposition. Signale les éléments dont
le verrou est incertain avant de modifier.

## Étape 4 : modifier au minimum

Applique seulement les changements listés. Pour un changement de texte, conserve la
mise en forme et la longueur utile. Pour une couleur, précise si elle est mesurée ou
choisie. Pour une image, vérifie la source et la licence. Pour un déplacement,
conserve les alignements et les contraintes compatibles. Ne « corrige » pas au passage
un détail non demandé, même s’il paraît imparfait : propose-le séparément.

## Étape 5 : gérer les conflits

Un conflit existe si la demande contredit un verrou, une contrainte, une licence, une
ressource manquante ou une preuve. Dans ce cas :

1. arrête la modification concernée ;
2. décris le conflit en une phrase ;
3. propose deux ou trois options claires avec leurs conséquences ;
4. demande une décision humaine.

Ne force jamais un verrou et ne invente pas une ressource pour éviter le conflit.

## Étape 6 : vérifier l’adaptation

Compare avant et après selon le niveau « fidélité d’adaptation » de la compétence
`verification-fidelite-visuelle`. Rends la liste des changements confirmés, des
éléments conservés et des points non vérifiés. Un contrôle visuel seul ne prouve pas
une identité de pixels.

## Étape 7 : permettre le retour arrière

Conserve l’état précédent ou la version antérieure. Décris comment revenir à la
référence d’origine sans perte. Le retour arrière est une action explicite de
l’utilisateur ; ne l’exécute pas automatiquement. Ne remplace jamais l’image ou le
modèle de référence d’origine.

## Journal de modification

Tiens une trace courte : date, auteur de la demande, éléments changés, éléments
verrouillés, ressources ajoutées, conflits, vérifications et statut final. Cette trace
sert de provenance et évite les dérives lors d’une reprise.

## Limites

Aucune opération automatique sur les fichiers, l’interface ou les applications.
Aucun préfixe de proposition d’auto-évolution n’est utilisé. La méthode ne remplace ni
la validation humaine ni les contrôles de sécurité de NEXUS-01.
