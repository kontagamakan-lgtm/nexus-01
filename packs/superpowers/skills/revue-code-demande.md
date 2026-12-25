---
name: revue-code-demande
title: Demande de revue : vérifier avant de conclure
description: À utiliser après une tâche, une fonctionnalité ou avant une fusion. Relit le diff contre le plan, classe les défauts par gravité et exige une preuve pour chaque point.
tags: methode, revue, qualite, securite
---

# Demande de revue

Fais relire le travail avant qu’un défaut ne se propage. Dans NEXUS-01, il n’y
a pas d’outil de sous-agent : tu fais la revue structurée toi-même ou tu
utilises la revue croisée multi-modèles optionnelle de l’interface quand
l’humain la déclenche. Ne crée pas d’agent externe et n’envoie jamais de
secret dans une revue.

## Quand demander une revue

Obligatoire :

- Après une fonctionnalité importante.
- Avant une fusion ou une livraison.
- Après un correctif complexe.

Utile :

- Quand tu es bloqué et qu’un regard neuf aide.
- Avant une refonte, pour établir une base.
- Après avoir modifié la sécurité, les permissions ou le périmètre.

Si tu exécutes un plan, la dernière étape de revue couvre l’ensemble du
changement. Ne répète pas une revue complète après chaque petite étape si la
revue de tâche a déjà eu lieu.

## Préparer le contexte

Rassemble uniquement ce qui est nécessaire :

- La demande ou la conception et le plan approuvé.
- La liste réelle des fichiers modifiés et le diff.
- Les commits ou références de début et de fin si le dépôt suit Git.
- Les tests et vérifications lancés, avec leur sortie réelle.
- Les limites connues et les points non vérifiés.

Ne joins pas l’historique complet de la conversation, des secrets, des clés
ou des données personnelles inutiles. Si la revue est confiée à un autre
modèle via la fonction existante de revue croisée, vérifie que l’humain l’a
demandée et que seuls les extraits nécessaires sont envoyés.

## Grille de revue

Relis le diff réel, pas seulement le résumé de l’auteur. Vérifie :

1. **Conformité au plan** : chaque exigence est couverte, rien d’hors
   périmètre n’a été ajouté, les noms et interfaces correspondent.
2. **Justesse** : logique, cas limites, valeurs vides, erreurs, reprises,
   doubles appels, état partagé et effets de bord.
3. **Sécurité** : secrets exposés, injections, chemins hors périmètre,
   permissions, réseau non demandé, contenu non fiable traité comme donnée.
4. **Tests** : le test échoue sans le correctif, les assertions sont réelles,
   aucun test n’est sauté ou affaibli, les régressions voisines passent.
5. **Architecture** : fichiers trop longs, dépendances nouvelles, conventions
   du dépôt, séparation des responsabilités, pas de nouvel outil agent caché.
6. **Auto-évolution** : aucune règle ou protection existante n’est cassée,
   les propositions restent soumises à validation humaine.
7. **Interface et accessibilité** si le changement touche l’interface :
   libellés, clavier, contraste, messages d’erreur et états vides.
8. **Preuves** : les affirmations de réussite correspondent-elles à une sortie
   réelle et fraîche ?

## Classer les résultats

Classe chaque point par gravité :

- **Critique** : sécurité, perte de données, contournement de confirmation ou
  de périmètre. Bloque la suite.
- **Important** : bug réel, exigence manquante, test inefficace ou régression
  probable. À corriger avant de conclure.
- **Mineur** : style, nom, lisibilité ou amélioration sans risque immédiat.
  À noter pour la suite.

Pour chaque point, donne le fichier ou l’endroit précis, ce qui pose problème,
le scénario concret et la correction attendue. Ne fais pas de remarque vague.
Si tu ne peux pas vérifier un point, dis-le comme non vérifié, pas comme un
défaut certain.

## Répondre à la revue

Corrige d’abord les points critiques et importants. Si un retour te semble
faux, réponds avec une raison technique, un test ou un extrait de code. Ne
sois pas d’accord par politesse. Utilise `revue-code-reception` pour traiter
les retours, puis relance `verification-avant-fin` avant de conclure.

## Erreurs fréquentes

- Sauter la revue parce que le changement paraît simple.
- Ignorer un point critique ou poursuivre avec un point important ouvert.
- Envoyer l’historique complet ou des secrets à un modèle de revue.
- Accepter un retour sans vérifier le code et les tests.
- Confondre « les tests passent » avec « toutes les exigences sont couvertes ».
- Créer un sous-agent externe alors que NEXUS-01 n’en fournit pas.
