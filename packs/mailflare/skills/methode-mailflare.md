---
name: methode-mailflare
title: Méthode Mailflare : organiser, rédiger et protéger sans serveur
description: Point d’entrée du pack Mailflare adapté à NEXUS-01. Guide une communication par courriel et des fichiers sains à partir de contenus fournis, sans serveur, sans envoi réel ni collecte.
tags: mailflare, methode, courriel, organisation, securite
---

# Méthode Mailflare pour NEXUS-01

Ce pack adapte les méthodes d’organisation et de communication de Mailflare
à NEXUS-01. Il ne fournit ni serveur, ni boîte aux lettres, ni accès SMTP,
IMAP, stockage ou calendrier. Il aide à rédiger, trier, sécuriser et
gouverner des échanges et des documents, à partir de contenus que
l’utilisateur fournit.

## Principes

1. **Minimisation** : ne demander que les messages, listes ou fichiers utiles
   à la demande. Ne pas recopier une boîte entière dans la réponse.
2. **Séparer fait, hypothèse et inconnu** : un en-tête absent, un score ou un
   silence ne prouve pas à lui seul une intention.
3. **Prudence non destructive** : proposer avant d’archiver, supprimer,
   bloquer, désinscrire, partager ou envoyer. Aucune opération réelle.
4. **Validation humaine** : l’utilisateur relit et confirme. Les
   confirmations, le HITL, le périmètre autorisé et l’audit restent inchangés.
5. **Données locales** : lire seulement les documents autorisés ou fournis.
   Ne pas appeler de service de messagerie, DNS, calendrier ou stockage.
6. **Auto-évolution préservée** : aucune entrée, règle ou boucle existante
   n’est modifiée. Source `mailflare` distincte ; le pack local est synchronisé
   automatiquement au démarrage de NEXUS-01 et l’import manuel reste disponible.

## Outils existants à utiliser

- `fs_read_text`, la recherche de fichiers et l’index documentaire pour lire
  les messages exportés, brouillons ou notes autorisés.
- La mémoire projet et les notes de travail pour garder les décisions.
- `skill_read` pour charger la compétence adaptée.
- Les Propositions et les confirmations pour préparer un changement sans
  l’exécuter. Ne jamais demander de mot de passe, de clé ou de jeton.

## Parcours recommandé

- Rédiger ou relire : `rediger-et-envoyer` et `phishing-et-pieces-jointes`.
- Relancer et suivre : `relances-et-suivi`.
- Trier et chercher : `trier-et-rechercher`.
- Trier les infolettres : `promotions-et-desabonnements`.
- Juger le spam et la réputation : `anti-spam-et-reputation`.
- Protéger les domaines : `delivrabilite-et-domaines`.
- Coordonner : `calendrier-et-reservation`.
- Stocker et partager : `fichiers-et-partage`.
- Protéger les accès : `comptes-et-secrets`.
- Encadrer l’assistant et MCP : `assistant-ia-et-mcp`.
- Sauvegarder et migrer : `sauvegardes-et-import`.
- Organiser l’équipe : `equipe-et-gouvernance`.

## Règle de sortie

Chaque conclusion indique la source, la date ou la période, ce qui est
observé, ce qui est supposé et ce qui manque. Écris « non vérifié » quand une
preuve manque. Ne prétends jamais avoir envoyé, supprimé, déplacé, partagé ou
connecté quoi que ce soit.
