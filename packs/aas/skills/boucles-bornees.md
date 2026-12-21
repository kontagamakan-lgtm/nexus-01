---
name: boucles-bornees
title: Concevoir une boucle bornée
description: Utiliser pour définir ou adapter une boucle d’agent bornée : vérifications observables, conditions d’arrêt, garde-fous, budgets et relais. Complète le garde-fou d’autonomie et la planification NEXUS.
tags: boucle, autonomie, arret, garde-fou, planification
related: evaluation-agent, contrats-reprise, rapport-relai
---

# Concevoir une boucle bornée

Une boucle est un système à rétroaction avec des états terminaux, pas une autorisation d’autonomie sans fin. Cette méthode aide à définir une boucle courte et vérifiable avec les règles NEXUS, sans catalogue externe ni fichier annexe.

## Quand l’utiliser

- L’utilisateur demande une boucle, un flux récurrent, une cadence d’automatisation ou un processus d’amélioration itératif.
- Il faut transformer un objectif en boucle bornée avec vérification et arrêt.
- Il faut adapter une boucle existante aux règles NEXUS : garde-fou d’autonomie, planification, confirmations et checkpoints.

Ne pas l’utiliser pour créer une boucle quand aucun retour ne peut changer l’action suivante : proposer alors un flux en une passe.

## Ancrer dans le réel

Utiliser seulement les faits fournis par l’utilisateur ou trouvés dans les fichiers et systèmes autorisés. Ne pas inventer de pile technique, d’outil, de métrique, de méthode de test, de fichier, de compteur, d’environnement, d’horaire, de budget, de permission ou de cible de déploiement. Quand un détail manque, rester générique, l’omettre s’il est inutile ou poser une question courte s’il change la sécurité ou la réussite. Ne jamais présenter une supposition comme une valeur par défaut raisonnable.

## Poser les questions utiles

Supposer que l’utilisateur connaît peu le vocabulaire des boucles. Poser une question courte à la fois, en langage courant, sans jargon inutile.

1. Que voulez-vous que l’agent accomplisse ?
2. Quand doit-il agir : à votre demande, selon un planning ou après un événement ?
3. Que peut-il consulter ou modifier ? Qu’est-ce qui est interdit ?
4. Comment saurez-vous que c’est réussi ?
5. Quand doit-il s’arrêter ou vous demander de l’aide ?

Ne pas redemander ce que l’utilisateur a déjà donné. Déduire l’action répétable minimale, ce qu’il faut mémoriser et le relais final à partir des réponses. S’arrêter dès que les questions restantes ne changent plus la conception.

## Construire le cycle

Chaque tour suit cette séquence :

1. **Observer** : lire l’état actuel et rassembler les preuves convenues. Ne pas réutiliser un état périmé.
2. **Choisir** : sélectionner l’action autorisée à plus forte valeur selon des critères explicites. Une seule action bornée par tour.
3. **Agir** : faire une modification réversible ou produire un candidat. Préserver le travail sans rapport.
4. **Vérifier** : lancer le même contrôle d’acceptation dans des conditions notées. Ne pas déplacer le critère après avoir vu le résultat.
5. **Consigner** : enregistrer l’action, la preuve, le résultat et le travail restant dans la trace ou le checkpoint.
6. **Répéter ou arrêter** : continuer seulement si le progrès est mesurable et qu’une limite reste disponible. Sinon entrer dans un état terminal nommé.

## Règles de garde-fou

- **Porte de réussite observable.** Remplacer « jusqu’à ce que ce soit bien » par une grille, un seuil, un test, une décision de relecture ou un ensemble fini de scénarios.
- **États terminaux nommés.** Prévoir selon le cas : réussite, aucun changement nécessaire, bloqué, accord requis, budget épuisé, stagnation. Ne jamais présenter une erreur ou un budget épuisé comme un succès.
- **Limite finie.** Utiliser la limite fournie par l’utilisateur. Sinon proposer une limite finie d’itérations ou de coût, clairement étiquetée comme proposition à valider avant toute activation sans surveillance. Ajouter aussi un arrêt sur absence de progrès. Un arrêt sur absence de progrès seul ne borne pas une boucle qui fait de minuscules gains.
- **Accord avant action sensible.** Toute action destructive, irréversible, en production, financière, touchant la vie privée ou envoyant un message externe demande une autorisation. Respecter une autorisation déjà donnée pour cette action et ce périmètre précis.
- **Signal de travail séparé de la porte finale.** Si on optimise un prompt, un modèle, un classement ou un artefact, la métrique utilisée pendant les essais ne doit pas devenir la seule preuve finale. Prévoir une vérification fraîche pour éviter le surapprentissage de la mesure.
- **Vérification indépendante.** Pour un résultat à fort impact, ne pas demander à la même action de créer et d’approuver. Utiliser une revue croisée ou l’accord humain si c’est prévu.
- **Relire avant d’agir.** Vérifier l’état courant avant toute action conséquente. Ne pas livrer un fichier partiel ni une hypothèse d’un tour précédent.
- **Pas d’activation automatique.** Concevoir une boucle n’autorise ni à activer un planning, ni à modifier la production, ni à envoyer des messages. N’implémenter ou n’activer que sur demande.

## Lien avec NEXUS

- Le garde-fou d’autonomie borne déjà les cycles, les budgets et les arrêts. Une boucle proposée doit respecter ces limites, pas les désactiver.
- Les actions `shell_run` gardent leur confirmation humaine. Les règles HITL et le contrat de périmètre s’appliquent.
- Un checkpoint enregistre l’état et l’action suivante exacte. La trace et le registre de preuves servent de retour pour le tour suivant.
- Les scénarios d’évaluation et la mesure d’auto-évolution fournissent un signal de contrôle séparé.
- Ne pas ajouter d’outil ni de script pour faire tourner la boucle.

## Livrer la boucle

Pour une adaptation ou une nouvelle boucle, garder la conception interne pour soi, sauf demande de détail. Rendre seulement :

- **Nom de la boucle** : court.
- **Phrase de résumé** : ce qu’elle fait et quand elle s’arrête.
- **Prompt** : un paragraphe court et autonome, idéalement moins de 80 mots, avec l’action bornée, le contrôle de retour, la règle d’arrêt et la limite d’accord. Utiliser les mots de l’utilisateur et omettre ce qui n’est pas utile.

Format de prompt conseillé : faire la tâche bornée ; après chaque changement, lancer le contrôle disponible et garder seulement les améliorations ; s’arrêter quand le but, la limite ou l’absence de progrès est atteint ; demander l’accord avant une action sensible.

## Limites

- La méthode ne remplace pas une vérification de catalogue vivant : aucun catalogue n’est fourni ici.
- Elle n’autorise ni planning, ni changement de production, ni action destructive, ni message externe sans demande explicite.
- Elle n’invente pas les détails manquants de pile, métrique, responsable, permission, cadence ou budget. Poser la question quand un détail change la sécurité ou la réussite.
- Une boucle bien rédigée ne garantit pas que le modèle suivra chaque tour ; le garde-fou et la vérification restent nécessaires.
