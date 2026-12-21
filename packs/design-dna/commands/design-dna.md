---
name: design-dna
description: Cadrer une demande de design graphique : affiche, visuel, image de référence, ressources, mode (scan, vérification, adaptation) et limites.
---

# Commande /design-dna

Prépare un cadrage court pour une demande de design graphique (affiche, visuel, image) :

{{prompt}}

Utilise les compétences Design DNA disponibles si elles sont importées :
`scan-design-preuve`, `modele-scene-design`, `verification-fidelite-visuelle`,
`adaptation-sans-derive` et `cycle-vie-modele-design`.

Réponds en cinq points courts :

1. **Image de référence** : demandée ou fournie, avec son rôle.
2. **Ressources fournies** : polices, palettes, fichiers sources, licences ou mesures.
3. **Mode choisi** : scan, vérification ou adaptation. Si le mode est ambigu, demande
   confirmation avant de continuer.
4. **Limites** : ce qui ne peut pas être mesuré ou prouvé sans outil ou moteur externe.
5. **Prochaine étape** : la première action utile, sans lancement automatique.

Règles : ne prétends jamais mesurer des pixels, des couleurs ou une police sans preuve ;
distingue `observé`, `mesuré`, `déduit`, `inconnu` et `non applicable` ; n’écris aucun
script et ne crée aucun nouvel outil. Respecte les verrous et signale tout conflit.
