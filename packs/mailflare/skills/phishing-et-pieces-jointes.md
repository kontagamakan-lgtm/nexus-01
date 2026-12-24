---
name: phishing-et-pieces-jointes
title: Hameçonnage et pièces jointes : vérifier avant d’ouvrir ou de répondre
description: À utiliser pour évaluer un message suspect ou une pièce jointe. Sépare l’expéditeur affiché du domaine réel, décrit les liens et fichiers dangereux et propose une vérification sans clic ni exécution.
tags: mailflare, phishing, securite, pieces-jointes, liens
---

# Hameçonnage et pièces jointes

Mailflare vérifie l’authentification de l’expéditeur, bloque les extensions
dangereuses et inspecte les archives sans antivirus complet. La méthode aide
à juger sans cliquer.

## Expéditeur et texte

- Comparer le nom affiché à l’adresse réelle. Vérifier le domaine après `@`
  et les lettres qui imitent un domaine connu. Un expéditeur inconnu qui se
  présente comme un service financier ou un dirigeant est suspect.
- Regarder `Répondre-à` : un écart avec l’expéditeur est inhabituel.
- Demander de l’argent, un code, un mot de passe, une validation urgente ou
  une discrétion n’est jamais prouvé par l’authentification. Un échec DMARC
  est un signal grave ; une réussite DMARC prouve seulement le domaine.
- Message inattendu avec lien, facture, colis, congé ou partage de fichier :
  vérifier par un autre canal connu, pas par le lien du message.

## Liens

- Comparer le texte affiché et la destination réelle quand elle est fournie.
  Signaler un raccourcisseur, un domaine imitant, une adresse IP, une barre
  inverse ou des caractères mélangés.
- Ne jamais cliquer, précharger, ouvrir ni faire de requête sur le lien.
  Recopier la destination entre crochets comme preuve et laisser
  l’utilisateur vérifier sur le site officiel qu’il connaît.

## Pièces jointes

Facteurs de risque :

- programmes et scripts exécutables (`.exe`, `.scr`, `.msi`, `.bat`, `.cmd`,
  `.js`, `.vbs`, `.ps1`, `.lnk`, `.hta`, `.sh`, `.apk`, `.dmg`, etc.) ;
- documents Office à macros (`.docm`, `.xlsm`, `.pptm`, etc.) ;
- conteneurs qui s’ouvrent dans le navigateur ou comme disque (`.html`,
  `.svg`, `.iso`, `.vhdx`, etc.) ;
- archives `.zip`, `.rar`, `.7z` ou protégées par mot de passe, dont le
  contenu ne peut pas être vérifié ;
- double extension comme `facture.pdf.exe`, caractères invisibles ou
  directionnels qui masquent le vrai type, type déclaré comme programme.

Mailflare n’a pas d’antivirus : un PDF ou une image d’aspect normal peut
contenir du code malveillant. Ne pas exécuter, extraire ni ouvrir une pièce
douteuse. Laisser l’utilisateur confirmer auprès de l’expéditeur.

## Livrable

Tableau : élément, fait observé, niveau de risque, vérification sûre,
action recommandée. Si l’utilisateur a déjà cliqué ou saisi un secret,
recommander l’isolement, le changement des accès et la conservation des
preuves, sans l’accuser. Aucune ouverture, requête ou suppression réelle.
