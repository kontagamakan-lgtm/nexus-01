---
name: unslop-followup
description: Revoir les écrans d’une visite anti-slop précédente et comparer les notes avant et après.
---
# Commande /unslop-followup

Demande à traiter : {{prompt}}

## Déroulé

1. Lis avec `skill_read` les compétences `unslop-anything`, `unslop-tells`,
   `unslop-rapport`, `unslop-profils` et la compétence de plateforme utile.
2. Cherche la dernière visite dans `.unslop-anything/visits/` avec les outils de
   lecture existants. Prends le périmètre nommé dans la demande, ou le plus
   récent tous périmètres confondus. Le nom de visite est
   `<AAAA-MM-JJ-HHmm>-<perimetre>` avec un compteur éventuel `-2`, `-3`. Compare
   l’horodatage, puis la date de modification à horodatage égal ; ne trie pas
   les noms comme du texte. Le périmètre doit correspondre exactement.
3. S’il n’y a aucune visite pour ce périmètre, dis-le et fais la revue comme
   `/unslop-review`. Ne fabrique pas de note avant.
4. Relis les mêmes écrans et les mêmes tâches, applique les étapes 1 à 8 de
   `unslop-anything` et compare chaque constat précédent avec le même test.
   Ne modifie aucun code : cette commande s’arrête à la comparaison.
5. Rends le rapport de `unslop-rapport`, avec la note avant, la nouvelle note et
   une ligne par dimension : `Parcours 2 -> 3`. Dis ce qui reste ouvert et ce qui
   n’a pas été vérifié.
6. Demande l’accord avant d’enregistrer la nouvelle visite sous un nom libre
   (`-2`, `-3`, etc.). N’écrase jamais l’ancienne et ne touche jamais aux
   fichiers de l’auto-évolution. Si la fiche dit `Visites: off`, ne propose pas
   d’enregistrement.

## Cadre

- Aucune modification, aucun script, aucun nouvel outil.
- Les confirmations et le périmètre de NEXUS-01 restent inchangés.
