---
name: design-review
description: Revue design en sept phases : WCAG AA, responsive, interaction, cohérence et verdict priorisé.
---

# Commande /design-review

Réalise une revue design en sept phases pour la demande suivante :

{{prompt}}

Utilise les compétences NEXUS disponibles si elles sont importées : `ui-ux-pro-max`, `ui-styling`, `brand` et les fiches `donnees-ux`, `donnees-palettes`, `donnees-typographie`, `donnees-stacks-web` ou `donnees-stacks-app` selon le contexte. Pour interroger une fiche volumineuse, utilise `skill_read` avec son nom et le paramètre optionnel `query` (recherche BM25 en lecture seule).

1. **Périmètre et preuves** : écran, page, fichier ou URL locale concerné, critères, outils disponibles. Utilise uniquement les outils navigateur ou capture déjà présents dans NEXUS si le contexte les autorise. Sinon, fais une revue statique du code ou de la description et dis-le clairement. N’invoque aucun sous-agent de revue, aucun serveur MCP de navigateur externe et aucun script d’audit.
2. **Structure et sémantique** : hiérarchie des titres, zones de page, navigation clavier, ordre de tabulation, noms accessibles, liens et boutons.
3. **Accessibilité WCAG AA** : contraste du texte (4,5:1 pour le normal, 3:1 pour le grand texte et les contrôles), focus visible, libellés, erreurs, alternatives des images, zoom 200 %, réduction du mouvement, information non portée par la couleur seule.
4. **Responsive et mise en page** : petits écrans (environ 320 px), tablette, bureau, débordements, lisibilité, cibles tactiles d’au moins 44 px, zones sûres, textes longs.
5. **Interaction et états** : survol, actif, focus, désactivé, chargement, erreur, vide, sélection ; formulaires, dialogues, notifications, retour utilisateur, actions destructrices.
6. **Cohérence visuelle et contenu** : tokens, palette, typographie, espacement, hiérarchie, ton, cohérence de marque, langue et libellés, absence de texte factice.
7. **Synthèse priorisée** : classer les constats en `Bloquant`, `Majeur`, `Mineur`, `Détail`. Pour chacun : localisation, preuve observée, correction proposée, statut `vérifié` ou `non vérifié`. Donner un verdict : prêt, prêt avec réserves ou non prêt, avec les limites de la revue.

Ne corrige pas le code automatiquement. Ne prétends pas avoir vu un rendu ou mesuré un contraste sans outil ni preuve. Ne crée aucun fichier d’audit, aucun script et aucun nouvel outil.
