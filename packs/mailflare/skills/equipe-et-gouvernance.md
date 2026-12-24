---
name: equipe-et-gouvernance
title: Équipe et gouvernance : rôles, boîtes partagées, audit et changements
description: À utiliser pour organiser les accès d’une équipe ou encadrer un changement sensible. Traite rôles, boîtes partagées, départs, journaux d’audit, règles de routage et extensions, sans modifier les droits ni l’auto-évolution.
tags: mailflare, equipe, gouvernance, audit, permissions
---

# Équipe et gouvernance

Mailflare distingue comptes, boîtes, administrateurs et accès aux
applications. Une gouvernance simple réduit les accès inutiles et les
changements risqués.

## Comptes et boîtes

- Une personne, un compte. Les boîtes partagées servent aux adresses d’équipe
  ou de service ; les alias reçoivent dans une boîte existante. Ne pas
  partager un mot de passe de compte : donner un accès nominatif.
- Limiter les droits au nécessaire. Une personne en lecture seule ou en
  envoi seul ne peut pas changer le mode des promotions, déplacer, forcer
  ou mettre à la corbeille certains messages. Réserver l’administration aux
  personnes qui en ont besoin.
- Revue périodique des accès : personne, rôle, boîtes, droits
  d’administration, dernière activité, clés et mots de passe d’application.
  Départ : désactiver, transférer les messages utiles, révoquer les clés et
  sessions, documenter le transfert.

## Journal d’audit et changements

- Les actions sensibles sont journalisées : suppression ou retrait d’une
  liste de suppression, confirmation, changement de domaine, webhook,
  import, changement de droits. Le journal indique qui, quand, quoi et le
  résultat ; il ne doit pas contenir de secret.
- Toute création de clé, modification de webhook, règle de transfert ou
  changement de domaine demande une confirmation d’identité et une
  explication écrite. Pour une action à fort impact : plan, responsable,
  fenêtre, sauvegarde, test, plan de retour, validation par une seconde
  personne.
- Les règles de routage ne doivent jamais supprimer ou transférer sans copie
  un message incertain. Les règles de newsletter restent non destructives.
- Ne pas modifier les MX quand MTA-STS est en `enforce`. Ne pas élargir une
  liste de suppression ou un accès sans preuve.

## Applications et extensions

- Mailflare est modulaire : activer seulement les applications et plugins
  utiles. Vérifier l’éditeur, la version, la licence et les droits demandés.
  Désinstaller ce qui n’est plus utilisé.
- Une mise à jour se teste avant la production et se documente. Les
  sauvegardes et migrations suivent leur propre procédure.
- Dans NEXUS-01, aucune application, aucun rôle, aucun plugin et aucun outil
  ne sont ajoutés. L’auto-évolution reste séparée : le pack est une source Markdown distincte,
  synchronisée automatiquement au démarrage de NEXUS-01, importable
  manuellement, sans écrasement.

## Livrable

Matrice des accès et plan de changement : personne ou ressource, droit
actuel, droit cible, justification, risque, preuve, validation, date de
revue. Toute action réelle reste hors de NEXUS.
