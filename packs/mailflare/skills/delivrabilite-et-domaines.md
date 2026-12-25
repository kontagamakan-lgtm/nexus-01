---
name: delivrabilite-et-domaines
title: Délivrabilité et domaines : DMARC, MTA-STS, rebonds et suppression
description: À utiliser pour analyser l’envoi ou la réception d’un domaine. Explique SPF, DKIM, DMARC, rapports, MTA-STS, TLS et liste de suppression, puis recommande des vérifications sans modifier le DNS.
tags: mailflare, delivrabilite, dmarc, mta-sts, domaines
---

# Délivrabilité et domaines

Mailflare aide à surveiller l’authentification et les erreurs d’envoi. La
méthode reste une aide à la décision : aucune modification DNS n’est faite
ici.

## Authentification et DMARC

- SPF, DKIM et DMARC disent qui a le droit d’envoyer pour un domaine. Une
  réussite prouve l’alignement, pas que le contenu est légitime.
- DMARC commence souvent en `p=none`, puis `quarantine`, puis `reject`.
  Mailflare ne relève jamais la politique automatiquement : c’est une
  décision du propriétaire, après observation des rapports.
- Les rapports agrégés arrivent à une adresse dédiée du domaine. Un rapport
  est vérifié seulement si le domaine expéditeur passe DMARC et si son
  organisation correspond au contact interne du rapport. Vérifier l’origine
  ne prouve pas que les chiffres sont vrais.
- Alertes utiles : source avec 10 échecs ou plus la veille et aucun succès
  sur les 30 jours précédents ; source fiable (90 % de succès sur 50 messages
  ou plus) tombée sous 50 % sur 10 messages ou plus ; aucun rapport vérifié
  pendant 7 jours. Les données sont gardées 180 jours. Ne pas crier au
  piratage sur un seul rapport non vérifié.

## MTA-STS et rapports TLS

- TLS-RPT rapporte les sessions TLS ; il demande les rapports DMARC actifs.
- MTA-STS publie une politique sur un hôte dédié. Démarrer en mode
  `testing`, observer les rapports, vérifier les certificats de chaque MX,
  puis passer en `enforce`.
- En mode `enforce`, Mailflare refuse les changements qui déplacent les MX
  tant que la politique n’est pas repassée en `testing`. Les hôtes MX sont
  lus, au plus 20. La politique peut rester en cache après désactivation.
- Ne pas publier une politique qui bloquerait un MX non vérifié. Ne pas
  toucher aux enregistrements sans plan de retour.

## Rebonds et liste de suppression

- Une liste par domaine d’envoi retient les rejets permanents et les plaintes
  pour spam. Les rebonds temporaires sont ignorés. Un rebond de courrier
  retourné n’est lu que s’il désigne un message envoyé par la boîte depuis
  moins de 30 jours et un destinataire présent dans À, Cc ou Cci.
- Une entrée non confirmée ne bloque pas. Elle devient confirmée après deux
  rebonds DMARC valides sur deux messages différents, un événement confirmé
  ou une confirmation manuelle. Un destinataire peut forger un rebond :
  relire la liste avant de confirmer ou de retirer.
- En mode « ignorer les destinataires supprimés », l’envoi est refusé ou filtré
  et les destinataires retirés sont journalisés. Une plainte ne devient jamais
  un simple rebond.
- Send-as : vérification par SMTP, code envoyé à l’adresse ou enregistrements
  DNS selon le fournisseur. Limites usuelles : 20 adresses et 5 domaines DNS
  par personne. Le domaine send-as n’envoie que ; ses MX ne changent pas.

Livrable : constat, preuve, risque, vérification recommandée, aucune action
DNS, SMTP ou de suppression exécutée dans NEXUS.
