---
name: comptes-et-secrets
title: Comptes et secrets : passkeys, double vérification, clés et révocation
description: À utiliser pour vérifier la sécurité des accès ou réagir à un secret exposé. Explique passkeys, codes de secours, SSO, mots de passe d’application, clés API et chiffrement, sans demander de secret.
tags: mailflare, comptes, securite, passkey, secrets
---

# Comptes et secrets

Mailflare empile plusieurs protections. La méthode aide à vérifier leur
cohérence et à réduire l’exposition sans manipuler de secret réel.

## Connexion

- **Passkey** : peut servir de second facteur ou de moyen unique. Prévoir
  plusieurs appareils et un administrateur de secours : la perte de toutes
  les passkeys peut verrouiller le compte.
- **Code à usage unique** : ajouter une application d’authentification, noter
  les codes de secours hors ligne, puis activer l’exigence du second facteur.
  Un code de secours se consomme et ne se partage pas.
- **SSO** : lier le compte par le fournisseur d’identité, pas par l’adresse
  courriel. Chaque liaison demande une confirmation fraîche. Délier déconnecte
  les autres appareils et applications et supprime les mots de passe
  d’application et clés API. Garder une passkey de secours si le fournisseur
  tombe.
- Mot de passe d’au moins 8 caractères. Le changer déconnecte les appareils
  mobiles et supprime les mots de passe d’application et clés API. Un lien de
  réinitialisation dure 30 minutes. Révoquer les sessions inconnues.

## Mots de passe d’application et clés

- Un mot de passe d’application évite le mot de passe principal pour une
  application de messagerie ou de calendrier. Mailflare en génère 16
  caractères, l’affiche une fois et ne stocke qu’un condensé SHA-256. Il est
  limité aux protocoles et boîtes choisis ; il n’ouvre pas l’interface web.
- La création exige une vérification d’identité récente. Les usages
  (dernière utilisation, protocole, IP) se consultent ; la révocation est
  immédiate. HTTPS est requis pour CalDAV et CardDAV ; le HTTP simple n’est
  pas protecteur.
- Les clés API et MCP portent des droits limités : boîtes et permissions
  choisies. La clé n’est affichée qu’une fois. L’approbation automatique des
  envois par une clé MCP est désactivée par défaut et suppose une identité
  vérifiée.
- Les jetons MCP sont chiffrés en AES-256-GCM si une clé de chiffrement est
  configurée. Sans elle, ils sont en clair dans la base et les sauvegardes.
  Une clé de chiffrement perdue oblige à retirer puis recréer les
  connexions. Les secrets de webhook ou de fournisseur peuvent aussi rester
  en clair : protéger les sauvegardes.
- Changer le mot de passe, le second facteur, réinitialiser un compte ou
  « se déconnecter partout » supprime les clés et mots de passe
  d’application ; les envois en attente liés sont annulés.

## Règle pour NEXUS-01

Ne jamais demander, afficher, recopier, journaliser ni enregistrer un mot de
passe, un code, une clé ou un jeton. Utiliser des exemples fictifs et des
listes de contrôle. En cas de secret exposé : localiser la fuite, révoquer,
faire tourner, vérifier les journaux, éviter de le remettre dans un fichier
ou un message. Aucune gestion d’authentification n’est ajoutée.
