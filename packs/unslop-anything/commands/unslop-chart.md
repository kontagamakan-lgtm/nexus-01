---
name: unslop-chart
description: Écrire ou actualiser la fiche de contexte anti-slop d’un projet, avec accord avant toute écriture.
---
# Commande /unslop-chart

Demande à traiter : {{prompt}}

## Déroulé

1. Lis avec `skill_read` la compétence `unslop-chart` et la compétence
   `unslop-anything` pour le cadre général.
2. Déduis du code, avec les outils de lecture existants : pile, plateformes,
   navigation, thème, couleur et police de marque, système de design et outils
   d’audience ou de publicité. Ne demande que ce que le code ne peut pas dire,
   en un seul message et au maximum quatre questions : tâches principales,
   utilisateurs et contexte, éléments de marque à garder, écrans ou contrôles
   interdits.
3. Si `.unslop-anything/chart.md` existe, compare-la au code et propose seulement
   les lignes à mettre à jour. Si seul l’ancien `.unslopovich/chart.md` existe,
   lis-le et demande l’accord avant toute fusion sans écrasement.
4. Rédige la fiche dans le format de `unslop-chart` (pile, plateformes, visites,
   tâches principales, utilisateurs et contexte, marque, exceptions acceptées,
   limites) en moins d’une page. Montre-la en entier.
5. Demande l’accord explicite avant de créer le dossier `.unslop-anything/` ou
   d’écrire la fiche, avec les outils existants et leurs confirmations. Sans
   accord, laisse la fiche dans la réponse.
6. Ne jamais écraser un fichier de visite, ne pas écrire dans un dossier hors du
   périmètre autorisé et ne jamais toucher aux fichiers de l’auto-évolution.
   Aucun secret ni donnée personnelle dans la fiche.

## Cadre

- Aucun script, aucun détecteur automatique, aucun nouvel outil.
- Les confirmations et le périmètre de NEXUS-01 restent obligatoires.
