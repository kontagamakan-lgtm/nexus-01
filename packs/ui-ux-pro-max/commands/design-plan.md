---
name: design-plan
description: Produire un système de design avant le markup : direction, tokens, typographie, composants et anti-patterns.
---

# Commande /design-plan

Prépare le système de design avant d’écrire le markup pour la demande suivante :

{{prompt}}

Utilise les compétences NEXUS disponibles si elles sont importées : `ui-ux-pro-max`, `brand`, `design-system`, `ui-styling` et les fiches de données utiles (`donnees-styles`, `donnees-produits`, `donnees-palettes`, `donnees-typographie`, `donnees-ux`, `donnees-composants`, `donnees-stacks-web` ou `donnees-stacks-app`). Pour interroger une fiche volumineuse, utilise `skill_read` avec son nom et le paramètre optionnel `query` (recherche BM25 en lecture seule).

Déroule en huit points courts, sans écrire de code d’interface avant la fin du plan :

1. **Cadre** : objectif, audience, plateforme, stack réelle et contraintes. Signale les hypothèses.
2. **Existant** : composants, styles, tokens ou chartes déjà présents à respecter. Ne propose pas d’installation ni de nouvelle bibliothèque sans demande.
3. **Direction** : un style dominant, au maximum deux accents secondaires, justifiés par le produit et l’audience ; styles et anti-patterns écartés. Si aucune fiche ne correspond exactement, dis-le et retombe sur les principes généraux.
4. **Tokens** : rôles de couleur (fond, surface, texte, atténué, bordure, primaire, accent, alerte, focus), valeurs proposées, contrastes à mesurer.
5. **Typographie et espacement** : rôles titre/texte, échelle courte, unité d’espacement, rayons et ombres.
6. **Composants et états** : composants clés, états normal/survol/actif/focus/désactivé/chargement/erreur/vide, comportement responsive et mobile, mouvement et réduction du mouvement.
7. **Anti-patterns et vérification** :liste courte des pièges à éviter pour ce contexte et des contrôles à faire (clavier, contraste, 320 px, zoom, textes longs).
8. **Limites** : ce qui n’a pas été vérifié dans une interface réelle.

Contraintes : utilise uniquement les outils NEXUS existants ; n’ajoute aucun outil, n’exécute aucun script externe de recherche ou de génération, n’appelle aucun service réseau. La checklist de vérification ci-dessus remplace toute compétence de design absente. N’écris ou ne modifie des fichiers que si la demande le prévoit et selon les règles du projet.
