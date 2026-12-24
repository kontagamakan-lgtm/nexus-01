---
name: anti-spam-et-reputation
title: Anti-spam et réputation : juger un message sans le supprimer
description: À utiliser pour expliquer un score de spam ou réviser un message suspect. Décrit les seuils, les signaux d’authentification, les relations et l’apprentissage, puis produit un avis prudent sans blocage automatique.
tags: mailflare, spam, reputation, authentification, tri
---

# Anti-spam et réputation

Mailflare note les messages entrants de 0 à 100. Le score est une aide, pas un
verdict moral. La méthode consiste à examiner les preuves avant d’agir.

## Seuils

- 40 à 69 : message marqué suspect, laissé dans son dossier sauf s’il atteint
  le seuil de spam.
- Strict : spam à 55. Normal : 70. Souple : 85. Ce réglage vaut pour les
  nouveaux messages de l’utilisateur, pas pour l’ancien courrier.
- Un échec de politique d’authentification, comme DMARC, va en spam à tous
  les niveaux. Si l’analyse échoue, le message est livré normalement.

## Signaux

- Authentification : SPF, DKIM, DMARC. Un expéditeur inconnu ne reçoit que la
  moitié des points positifs ; un contact enregistré ou déjà contacté reçoit
  le crédit entier. Une relation ne compense jamais un échec
  d’authentification.
- Réputation : signal appris par boîte, sur l’expéditeur, le domaine, le
  contenu ou une empreinte. Les messages marqués spam ou légitimes plusieurs
  fois pèsent dans la décision.
- Relations : contact enregistré, personne déjà contactée, expéditeur ou
  domaine souvent marqué légitime, adresse ayant écrit deux fois sans plainte.
- Contenu et structure : urgence, vente SEO ou trafic pour le domaine de
  l’utilisateur (+45 pour un premier contact sans désinscription), liens,
  pièces, formulaires, texte caché ou HTML seul.
- Réputation externe : liste de blocage, âge du domaine, verdict du
  fournisseur, imitation de marque ou de domaine.

## Apprentissage et blocage

- « Signaler comme spam » et « Pas spam » entraînent le filtre par boîte.
  Changer une décision annule l’entraînement précédent. Ne pas marquer par
  colère ni sans regarder.
- Bloquer un contact est plus étroit que bloquer un domaine. Le blocage de
  domaine n’est pas proposé pour les fournisseurs partagés et refusé pour ses
  propres domaines. Les règles de blocage se retirent dans les règles de la
  boîte.
- Préférer le dossier spam à la suppression. Un faux positif est récupérable
  plus facilement qu’un message effacé.

## Livrable

Indique la bande de score estimée ou le score fourni, les preuves par
catégorie, ce qui est incertain, l’action recommandée (livrer, vérifier,
signaler, bloquer) et la réversibilité. N’active aucun filtre et ne bloque
aucun expéditeur dans NEXUS.
