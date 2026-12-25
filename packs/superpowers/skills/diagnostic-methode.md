---
name: diagnostic-methode
title: Diagnostic de la méthode : comprendre ce qui a dérapé
description: À utiliser quand une session ou une méthode Superpowers dérape. Appuie le diagnostic sur les traces, l’audit, les évaluations et le diff réel, sans télécharger ni exposer de données.
tags: methode, diagnostic, audit, traces
---

# Diagnostic de la méthode

Cette compétence adapte le diagnostic de Superpowers aux traces locales de
NEXUS-01. Elle sert quand une session a mal tourné : travail répété, plan
ignoré, compétence qui ne s’est pas déclenchée, réponse trop chère ou trop
longue, blocage ou résultat décevant.

## Règle principale

Ne devine pas ce qui a causé le problème. Appuie chaque constat sur un élément
observable : trace, événement d’audit, sortie de test, diff, évaluation ou
message exact. Sans preuve, écris « non vérifié ».

## Où regarder dans NEXUS-01

- Les traces et événements de la tâche concernée dans l’interface ou les
  artefacts locaux.
- Le journal d’audit : import, refus, confirmation, périmètre, propositions.
- Les évaluations et scénarios existants.
- Le plan, les compétences lues et les commandes automatiques de la session.
- Le diff et les fichiers réellement modifiés.
- Les temps et le nombre d’étapes de la tâche.

Ne lis que ce qui est nécessaire. Masque les secrets et ne copie jamais une
clé API, un mot de passe ou une donnée personnelle dans un rapport. N’envoie
aucun journal vers un service externe et ne crée pas de paquet de rapport
automatique.

## Démarche

1. **Définir le symptôme** : que devait-il se passer, que s’est-il passé et
   à quel moment précis ?
2. **Recueillir les preuves** : extraits de traces, événements, messages,
   commandes et sorties réelles. Indique pour chaque preuve sa source et son
   horodatage si disponible.
3. **Reconstituer le déroulement** : quelles compétences ont été chargées,
   quelles commandes ont été proposées, quels outils ont été appelés, quelles
   confirmations ont bloqué ou non.
4. **Comparer au plan ou à la méthode** : l’étape attendue manquait-elle, a-t-elle
   été sautée, répétée ou exécutée dans le mauvais ordre ?
5. **Formuler une cause probable** : une phrase claire, appuyée par les preuves.
   Distingue la cause certaine de l’hypothèse.
6. **Proposer une correction** : une règle de compétence, une description de
   commande, un test, un réglage ou une action humaine. Ne modifie pas
   silencieusement l’auto-évolution, les protections ou les packs source.

## Questions utiles

- La compétence était-elle importée et active ?
- Était-elle visible dans `skill_list` et lisible avec `skill_read` ?
- La commande automatique correspondante était-elle présente dans le contexte ?
- Le plan était-il approuvé, complet et accessible ?
- Une confirmation ou un garde-fou a-t-il bloqué l’action, et pourquoi ?
- Une erreur a-t-elle été masquée ou un test affaibli ?
- Le modèle a-t-il répété un appel ou ignoré un résultat d’outil ?
- Le coût vient-il d’un nombre d’étapes, d’un contexte trop long ou d’un
  mauvais choix de modèle ?

## Rapport

Rends un rapport court :

- le symptôme observé ;
- les preuves, avec source et extrait borné ;
- ce qui est confirmé et ce qui reste une hypothèse ;
- la cause la plus probable ;
- la correction proposée et son risque ;
- ce qui n’a pas pu être vérifié.

Ne propose pas de supprimer une trace ou un journal pour « nettoyer ». Ne
modifie pas une compétence d’un pack sans suivre la procédure de mise à jour
et d’épinglage. Si la correction concerne une règle de sécurité ou
l’auto-évolution, elle passe par une proposition et une validation humaine.

## Signes d’alerte

- Tu accuses un modèle sans extrait de trace.
- Tu inventes une chronologie non observée.
- Tu colles des secrets ou des données personnelles dans le rapport.
- Tu modifies la règle au hasard avant d’avoir identifié la cause.
- Tu contournes le circuit de validation humaine.
- Tu confonds corrélation et cause certaine.
