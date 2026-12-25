---
name: evenements-et-proprietes
title: Événements et propriétés : nommer peu, mesurer juste
description: À utiliser pour définir un plan d’événements et de propriétés. Impose des noms stables, des dimensions bornées et aucune donnée personnelle, avec des exemples d’événements personnalisés sans télémétrie cachée.
tags: umami, evenements, proprietes, plan-de-mesure
---

# Événements et propriétés

Umami distingue les pages vues des événements personnalisés, avec des
propriétés pour qualifier une action. Une bonne taxonomie réduit le bruit et
évite de transformer l’analytique en dossier individuel.

## Plan minimal

Pour chaque événement, écris :

- Nom stable, au format `objet_action`, en minuscules, sans date ni variante.
- Question à laquelle il répond. S’il n’en sert aucune, supprime-le.
- Déclenchement exact : clic, envoi réussi, étape terminée. Ne compte pas un
  clic comme une conversion si le résultat n’est pas confirmé.
- Propriétés utiles : type, plan, langue, version, résultat. Limite chaque
  événement à un petit nombre de propriétés.
- Valeurs autorisées : listes fermées plutôt que texte libre.
- Propriétaire, date de création et règle de suppression.

## Interdits

Aucune propriété ne contient de courriel, nom, téléphone, adresse, identifiant
de compte, jeton, mot de passe, numéro de carte ou message saisi par une
personne. Ne mets pas l’URL complète dans une propriété : préfère un chemin
normalisé ou un identifiant de page stable. Ne crée pas d’événement pour
chaque clic anodin.

## Qualité

- Vérifie que deux événements ne comptent pas deux fois la même action.
- Prépare un tableau de correspondance entre anciens et nouveaux noms.
- Compare les volumes avant et après changement sur une période commune.
- Signale les événements jamais observés ou sans propriétaire.
- Rappelle qu’un événement manquant peut venir d’un blocage, d’une page non
  instrumentée ou d’un filtre trop strict, pas seulement d’une absence d’usage.

## Livrable

Rends un dictionnaire : nom, rôle, déclenchement, propriétés, valeurs permises,
exemple sûr, propriétaire et indicateur associé. Ajoute la liste explicite des
données exclues et des événements abandonnés. Ce texte ne crée aucun code de
collecte et ne modifie pas l’auto-évolution.
