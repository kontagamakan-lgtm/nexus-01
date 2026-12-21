---
name: audit-accessibilite
title: Auditer l’accessibilité WCAG
description: Utiliser pour auditer des pages ou parcours contre un niveau WCAG déclaré : clavier, focus, contraste, lecteur d’écran, et séparation des contrôles automatiques et manuels. Ne certifie pas sans essais réels.
tags: accessibilite, wcag, clavier, contraste, audit
related: evaluation-agent
---

# Auditer l’accessibilité WCAG

Évaluer les pages et parcours fournis contre l’édition et le niveau WCAG convenus. Noter les barrières observées, la couverture réelle des tests, les priorités de correction et les contrôles manuels non faits. Un scan automatique seul n’établit jamais la conformité.

Cette méthode sert à maintenir le travail WCAG 2.2 AA déjà fait dans NEXUS et à documenter honnêtement ses limites.

## Quand l’utiliser

- Auditer une interface ou un parcours contre WCAG.
- Identifier des barrières clavier, lecteur d’écran, focus ou contraste et fixer les priorités.
- Préparer des preuves de contrôle ou vérifier une correction.
- Compléter l’audit automatisé par une passe manuelle.

Ne pas l’utiliser pour un avis visuel général sans périmètre d’accessibilité, ni quand l’interface, les maquettes ou le contenu ne sont pas accessibles.

## Exigences de cadrage

Avant de commencer, écrire :

- l’édition et le niveau WCAG visés ;
- les pages, routes et parcours cibles ;
- l’environnement de test autorisé et sa taille ou son zoom ;
- les outils disponibles et les états représentatifs : chargement, vide, erreur, occupé, désactivé, modale, toast ;
- ce qui n’est pas accessible au testeur.

Un périmètre manquant ou une interface inaccessible est une limite explicite, pas un audit réussi.

## Démarche

1. **Confirmer le périmètre.** Lister les parcours clés et les états à couvrir. Ne pas généraliser un résultat à tout le produit.
2. **Lancer les contrôles automatiques.** Relever les violations de base, les noms accessibles manquants, les problèmes de structure et les zones non couvertes. Noter la version de l’outil et les règles activées.
3. **Tester au clavier.** Parcourir chaque parcours sans pointeur : ordre logique, indication visible du focus, lien d’évitement, absence de piège, atteinte de tous les contrôles, modale qui rend le fond inerte et rend le focus à l’ouverture et à la fermeture, changement de page qui place le focus au bon endroit.
4. **Tester les annonces dynamiques.** Vérifier les zones de statut, les erreurs, les toasts, les dialogues et les onglets. Un changement visuel doit être exposé quand il est important pour la tâche.
5. **Tester avec un lecteur d’écran réel quand c’est possible.** Noter le lecteur, sa version et les parcours faits. Si aucun lecteur réel n’est disponible, vérifier l’arbre d’accessibilité et écrire clairement « non testé avec synthèse vocale ». Ne pas présenter l’arbre comme un essai vocal.
6. **Mesurer le contraste.** Calculer les ratios sur les styles rendus, avec composition des fonds translucides et de l’opacité. Seuils usuels : 4,5:1 pour le texte normal, 3:1 pour le grand texte et les éléments d’interface. Exclure seulement ce que WCAG exempte, par exemple un contrôle désactivé, en l’indiquant.
7. **Tester zoom et espacement.** Vérifier le zoom 400 % et l’espacement de texte accru selon les critères de redimensionnement. Contrôler les débordements horizontaux et les textes coupés dans les pages et les modales.
8. **Coter et relier.** Pour chaque constat, donner le critère WCAG, la gravité, l’utilisateur touché, la preuve et la correction proposée.
9. **Corriger puis rejouer.** Après correction, refaire l’interaction qui échouait et les contrôles voisins. Ne pas annoncer une réussite sans nouveau résultat observé.

## Format du rapport

- **Périmètre** : dates, version, environnement, pages, états et outils.
- **Contrôles automatiques** : résultats et couverture.
- **Contrôles manuels** : clavier, focus, lecteur d’écran ou arbre d’accessibilité, contraste, zoom, espacement.
- **Constats** : identifiant, critère, gravité, preuve, impact, correction.
- **Non vérifié** : parcours non testés, états non couverts, absence de lecteur réel.
- **Verdict** : prêt, prêt sous réserve ou non conforme pour le périmètre déclaré. Jamais « conforme au produit entier » après un seul scan.

## Exemple

Demande : auditer au clavier le parcours de commande d’une interface locale contre WCAG 2.2 AA. Noter l’environnement et les états testés. Vérifier l’ordre de tabulation, le focus visible, les étiquettes de champs, les erreurs de validation et la fin du parcours sans pointeur. Relier chaque barrière à son critère et à sa preuve. Marquer « en attente » les contrôles lecteur d’écran non réalisés et les états non visités. Corriger, puis refaire l’interaction en échec. Ne pas conclure que tout le produit est conforme.

## Limites

- Un scan automatique détecte une partie des problèmes seulement.
- Sans lecteur d’écran réel avec synthèse vocale, les annonces et l’ordre de lecture restent partiellement vérifiés.
- Les contrastes calculés sur styles rendus ne remplacent pas une vérification sur chaque thème et chaque état si ceux-ci ne sont pas listés.
- Cette méthode ne certifie pas les 87 critères WCAG 2.2 AA et ne remplace pas un audit humain complet.
- Ne pas traiter un résultat comme une validation définitive sans essai dans l’environnement cible.
