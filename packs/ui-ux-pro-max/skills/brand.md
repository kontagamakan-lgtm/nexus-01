---
name: brand
title: Cadre d’identité de marque
description: Construire et maintenir voix, messaging, charte visuelle et cohérence de marque en Markdown. Sans script de synchronisation ni service externe.
tags: design, marque, brand, charte, voix
related: ui-ux-pro-max, design-system, routage-design
---

# Cadre d’identité de marque

## Rôle

Aider à définir, documenter et contrôler une identité de marque : fondation stratégique, voix et ton, messaging, système visuel, organisation des assets et audit de cohérence. Cette compétence reprend les 11 repères Markdown du skill `brand` source sous forme condensée et un modèle de charte. Elle ne contient aucun script Node de synchronisation, aucune écriture automatique et aucun appel réseau.

Utiliser pour : créer une charte, aligner une page sur une marque existante, rédiger des messages clés, organiser un dossier de marque, auditer une incohérence.
Ne pas utiliser pour : générer un logo bitmap, télécharger des polices ou des photos, publier automatiquement des assets.

## 1. Entrées à collecter

Chercher d’abord dans le projet et le contexte disponible : nom, activité, offre, audience, promesse, personnalité, concurrents, preuves, ton actuel, couleurs, polices, logo et assets existants. Ne demander à l’utilisateur que l’information bloquante manquante. Si une information manque, écrire une hypothèse explicite au lieu d’inventer un fait.

## 2. Fondation stratégique

Remplir un tableau court et vérifiable :

- **Mission** : ce que la marque fait, pour qui et pourquoi.
- **Vision** : le changement visé à moyen terme.
- **Valeurs** : 3 à 5 valeurs, chacune avec un comportement concret attendu.
- **Positionnement** : catégorie, différence clé, raison de croire.
- **Promesse** : bénéfice principal en une phrase.
- **Personnalité** : 4 traits maximum, avec la contrepartie « nous ne sommes pas ».
- **Audience** : segments, besoins, objections, niveau de familiarité.
- **Preuves** : chiffres, garanties, témoignages ou démonstrations disponibles.

Refuser les formules vagues (« innovant », « centré utilisateur ») tant qu’elles ne sont pas traduites par un comportement ou une preuve.

## 3. Voix et ton

Définir la voix comme la personnalité constante, et le ton comme son adaptation au contexte.

| Contexte | Objectif du ton | À éviter |
| --- | --- | --- |
| Interface produit | Guider, rassurer, rester bref. | Jargon, humour ambigu, phrases culpabilisantes. |
| Page d’accueil | Donner envie et expliquer la valeur. | Superlatifs sans preuve, promesses floues. |
| Erreur | Expliquer, rassurer, indiquer la sortie. | Blâmer l’utilisateur, code technique seul, ton léger. |
| Assistance | Écouter, confirmer, agir. | Réponses robotiques, excuses répétées sans solution. |
| Réseaux sociaux | Rester reconnaissable et conversationnel. | Ton contradictoire avec le produit, racolage. |
| Mentions légales | Être précis et neutre. | Style promotionnel, ambiguïté. |

Pour chaque trait de voix, préciser : « nous sommes », « nous ne sommes pas », « cela sonne comme », « à éviter ». Tenir un lexique : termes maison, termes interdits, règles de casse, tutoiement ou vouvoiement.

## 4. Messaging

Construire une hiérarchie réutilisable :

1. Une proposition de valeur en une phrase : bénéfice + public + différence.
2. Un message principal par audience ou par offre.
3. Trois à cinq messages secondaires, chacun appuyé par une preuve.
4. Les objections fréquentes et une réponse courte.
5. Un texte de présentation court (25 mots), moyen (50 mots) et long (100 mots).
6. Une liste « à dire / à ne pas dire » avec des exemples réels.

Les titres suivent une promesse concrète. Les CTA disent l’action (« Créer un espace », « Voir les tarifs ») plutôt qu’un « En savoir plus » générique.

## 5. Identité visuelle

### Logo

Documenter les variantes (principal, horizontal, symbole, monochrome clair/sombre), l’espace de protection, la taille minimale, le fond autorisé, les usages interdits (déformation, rotation, recolorisation hors palette, ajout d’effet). Ne pas redessiner un logo sans demande explicite ; si aucun logo n’existe, fournir un brief et des directions typographiques, pas un faux logo définitif.

### Couleurs

Décrire les rôles avant les codes : primaire, secondaire, accent, neutres, succès, avertissement, erreur, information. Fournir les valeurs et les usages, puis les contrastes mesurés. Une couleur de marque n’est pas automatiquement une couleur de texte accessible.

### Typographie

Définir une famille de titres, une famille de texte et éventuellement une famille monospace. Préciser les graisses, tailles, hauteurs de ligne, usages et solutions de repli. Vérifier la licence et la disponibilité ; ce pack n’embarque aucune police.

### Imagerie et iconographie

Décrire le style de photo ou d’illustration, les sujets à montrer ou à éviter, le cadrage, les traitements, et le style d’icônes (trait, remplissage, épaisseur). Ne jamais promettre des assets qui ne sont pas fournis.

### Mise en page et mouvement

Préciser les principes de grille, d’espacement, de hiérarchie, de rayons et d’ombres, puis une intention de mouvement compatible avec la réduction du mouvement.

## 6. Organisation des assets

Proposer une arborescence simple et une convention de nommage stable :

- `assets/brand/logo/` : variantes et versions clairement nommées.
- `assets/brand/icones/` : icônes locales autorisées.
- `assets/brand/images/` : images validées, avec source et licence dans un fichier de suivi.
- `docs/brand/` : charte, messaging et lexique.
- `tokens/` ou l’emplacement prévu par le projet : tokens de couleur et de typographie.

Chaque asset important porte : nom du fichier, format, dimensions, variante, source, licence et date de validation. Les mises à jour sont manuelles et validées par un humain ; aucun script de synchronisation n’est fourni ni exécuté.

## 7. Modèle de charte Markdown

Copier ce squelette dans un fichier de documentation du projet, sans l’inventer à la place des décisions humaines :

```markdown
# Charte de marque — [Nom]

## Fondation
- Mission :
- Vision :
- Valeurs :
- Positionnement :
- Promesse :
- Personnalité :

## Voix et ton
- Traits :
- Contexte produit :
- Contexte erreur :
- Lexique :

## Messaging
- Proposition de valeur :
- Messages clés :
- Preuves :
- Objections :

## Identité visuelle
- Logo :
- Palette et rôles :
- Typographie :
- Imagerie :
- Icônes :
- Grille et mouvement :

## Assets
- Emplacement :
- Nommage :
- Licences :

## Contrôle de cohérence
- Points de contrôle :
- Décisions à valider :
```

## 8. Audit de cohérence

Vérifier par échantillon : page d’accueil, écran produit, e-mail ou message type, erreur, support. Pour chaque point, noter « conforme », « écart mineur » ou « écart bloquant » avec la preuve :

- la promesse et les messages correspondent à la charte ;
- le ton est constant et adapté au contexte ;
- les couleurs et la typographie utilisent les rôles définis ;
- le logo est utilisé dans une variante autorisée ;
- les icônes et images respectent le style ;
- les contrastes sont mesurés ;
- les assets ont une licence et une source connues ;
- les CTA correspondent à l’étape du parcours.

## 9. Limites

Cette compétence est Markdown seul. Elle ne génère pas d’images, ne cherche pas de polices, n’appelle aucun service externe et ne synchronise aucun fichier automatiquement. Les marques, polices, photos et icônes tierces gardent leurs licences propres.
