---
name: contrats-reprise
title: Contrats de tâche et reprise
description: Utiliser pour une tâche longue ou interrompue : contrat lisible avec identifiants stables, critères d’acceptation, preuves, checkpoints et état exact de reprise. Adapté aux checkpoints et à la mémoire projet NEXUS.
tags: contrat, reprise, checkpoint, preuves, taches-longues
related: rapport-relai, preuves-execution, relais-contexte
---

# Contrats de tâche et reprise

Transformer une demande d’implémentation longue en contrat lisible par un nouvel agent, qui peut le relire, le mettre à jour, le vérifier et reprendre sans reconstruire tout le projet depuis la conversation. Séparer l’intention stable de l’état d’exécution mutable. Exiger une preuve avant de déclarer une tâche terminée.

Cette méthode adapte le principe des contrats de reprise à NEXUS. Elle n’ajoute aucun outil et ne dépend d’aucun gestionnaire de version externe.

## Quand l’utiliser

- Le travail couvre plusieurs sessions, plusieurs tâches ou plusieurs fenêtres de contexte.
- Des dépendances ou des critères d’acceptation doivent survivre à une interruption.
- Il faut un point de reprise exact plutôt qu’un récit de passation.
- Une tâche peut sembler finie avant d’avoir une preuve d’exécution, de test ou d’artefact.
- Il faut préserver un travail partiel et des changements sans rapport.

Ne pas l’utiliser pour une petite tâche terminée et vérifiée en une seule session. Si les exigences ne sont pas encore stables, les clarifier avant de figer le contrat.

## Réutiliser les documents existants

Avant de créer des fichiers, inspecter le dossier autorisé. Réutiliser un document équivalent et les noms déjà utilisés par le projet quand leur rôle est clair. Pour un travail long, l’ensemble logique minimal est :

- **Contrat** : intention stable, périmètre, tâches, acceptation et définition de terminé. Ce n’est pas un journal d’activité.
- **Suivi des tâches** : état courant, dépendances et liens vers les preuves. Ce n’est pas une copie du contrat.
- **Checkpoint** : position actuelle faisant autorité et action suivante exacte. Ce n’est pas un résumé vague.
- **Décisions** : choix matériels, alternatives et raisons. Ce n’est pas une transcription.
- **Validation** : contrôles réellement lancés, résultats, preuves et points non résolus. Ce n’est pas une liste de tests prévus.

Ces rôles peuvent être portés par des documents existants, une note de projet ou les checkpoints NEXUS. Ne pas renommer un document existant ni créer des fichiers parallèles juste pour imiter cette liste. Pour une tâche petite, garder moins de documents.

## Définir l’autorité

- Les instructions actuelles de l’utilisateur et les consignes du projet gouvernent l’autorisation et le périmètre.
- Le contrat gouverne l’intention. Ne pas le modifier en silence pour le faire correspondre au code actuel.
- Les fichiers réels, les traces, les checkpoints, les résultats d’outils et les contrôles exécutés font foi pour l’état d’avancement.
- Les documents de suivi résument cet état ; ils ne remplacent pas une preuve contraire sur le disque.

En cas de désaccord entre document et réalité, réconcilier le statut à partir des preuves tout en préservant l’intention du contrat. Remonter tout conflit qui change matériellement le périmètre, le comportement ou l’acceptation.

## Écrire un contrat autonome

Un nouvel agent doit comprendre le travail sans la conversation d’origine. Inclure :

1. objectif et résultats observables ;
2. état de départ et contraintes importantes ;
3. travail inclus, exclusions et limites d’autorisation ;
4. règles de fonctionnement, d’interruption et de validation ;
5. tâches avec identifiants stables, dépendances, acceptation et points de reprise ;
6. définition finale de terminé et format de relais.

Utiliser des identifiants stables comme `T03` et `T03.2`. Ne jamais renuméroter après le début de l’exécution : ajouter un identifiant ou marquer explicitement une tâche comme obsolète.

Chaque tâche contient : un résultat observable, des sous-tâches, les dépendances, l’acceptation et le point de reprise. Écrire l’acceptation en termes réussite ou échec. La création d’un fichier ou la présence de code n’est pas une acceptation, sauf si c’est réellement toute l’exigence.

## Lire avant d’agir

Au début d’une session ou après une interruption, lire dans cet ordre :

1. les consignes du projet et de l’utilisateur ;
2. le contrat ;
3. le suivi des tâches, le checkpoint, les décisions et la validation ;
4. l’état réel des fichiers concernés, les traces et les checkpoints NEXUS disponibles ;
5. seulement le code, les tests et les artefacts nécessaires à la tâche active.

Réconcilier le checkpoint avec le disque avant de modifier. Préserver les changements partiels et sans rapport. Reprendre exactement la sous-tâche inachevée si elle est encore valide ; sinon noter pourquoi l’action suivante change.

## Écrire peu et durablement

- Changer le contrat seulement si l’utilisateur modifie l’intention ou si une ambiguïté est volontairement résolue.
- Mettre à jour le suivi quand une tâche démarre, se bloque ou devient terminée avec preuve.
- Remplacer le checkpoint par l’état de reprise le plus récent faisant autorité.
- Ajouter une décision seulement si elle contraint la suite.
- Ajouter une validation seulement après un contrôle réellement lancé ou explicitement noté comme non lancé.
- Mettre à jour le checkpoint après un incrément utile et avant de s’arrêter.

Ne pas recopier le même statut dans tous les documents. Pointer vers le document propriétaire.

## Statuts avec preuve

Utiliser un vocabulaire court : `pending`, `in_progress`, `blocked`, `done`. Une tâche ne passe à `done` que si ses critères d’acceptation ont une preuve à l’appui.

Pour chaque validation, noter : date et état des fichiers concernés, commande exacte ou procédure manuelle, environnement s’il change le résultat, résultat avec échecs et contrôles ignorés, chemin de l’artefact ou du journal, réserves ou portes non résolues.

Lancer le plus petit contrôle qui prouve l’incrément pendant le travail. Lancer les suites plus larges aux jalons ou quand le risque l’exige. Ne jamais présenter un contrôle prévu, simulé ou réputé réussi comme un comportement observé.

## Rendre le checkpoint exécutable

Le checkpoint doit permettre de continuer immédiatement. Y noter :

- date de mise à jour, identifiant d’exécution ou de checkpoint ;
- tâche active, sous-tâche active et statut ;
- comportement terminé avec preuve et lien ;
- travail en cours, fichiers et état partiel à préserver ;
- validations réellement lancées et résultat exact ;
- blocages ou incertitudes, responsable et condition de levée ;
- changements préexistants ou sans rapport ;
- **action suivante exacte** : une seule modification, inspection ou commande concrète ;
- vérification suivante prévue après cette action.

Éviter « continuer l’implémentation » ou « finir les tests ». Si l’agent suivant doit deviner ce que ces mots veulent dire, le checkpoint est incomplet.

## Boucle d’exécution

1. Choisir la plus petite tâche dont les dépendances sont prêtes.
2. La marquer `in_progress` et annoncer l’incrément visé.
3. Inspecter le chemin réel qui porte le comportement.
4. Faire la modification minimale dans le périmètre.
5. Lancer la vérification ciblée et noter le résultat réel.
6. Mettre à jour le statut seulement à partir de cette preuve.
7. Rafraîchir le checkpoint avec une action suivante exacte.
8. Recommencer jusqu’à ce que chaque point de la définition de terminé soit vérifié ou explicitement bloqué.

Au relais final, donner les résultats terminés, les preuves, les blocages non résolus et l’action suivante exacte s’il reste du travail. Ne pas transformer une tâche partiellement terminée en contrat global terminé.

## Erreurs fréquentes

- Renuméroter les tâches après le début.
- Prendre une case cochée pour une preuve au lieu de lier le résultat.
- Ne noter que les chemins heureux et perdre les essais échoués utiles à la décision.
- Rejouer tout l’historique au lieu de charger l’état courant faisant autorité.
- Laisser une découverte d’implémentation élargir le contrat en silence.
- Lancer une suite complète coûteuse après chaque petite modification sans faire le contrôle ciblé qui isole le défaut.
- Enregistrer identifiants, jetons, données privées ou sorties sensibles dans les documents de suivi.

## Limites

- La structure préserve l’état d’exécution mais ne résout pas une intention produit floue ni ne choisit entre plusieurs résultats possibles pour l’utilisateur.
- La qualité des preuves dépend de contrôles qui exercent le comportement réel. Des documents complets ne prouvent pas que l’implémentation est correcte.
- Des écrivains concurrents ont besoin d’une coordination pour éviter des checkpoints contradictoires.
- Les cinq rôles documentaires sont inutiles pour une petite tâche : réutiliser moins de documents quand ils assurent déjà ces rôles.
- Aucun résultat n’est conservé automatiquement par cette méthode : utiliser les checkpoints NEXUS et les documents autorisés.
