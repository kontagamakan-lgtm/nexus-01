---
name: freefall-diagnostic
title: Diagnostic Freefall : latence, flux et capacités
description: Diagnostiquer avec les observations Freefall de NEXUS-01 : chronométrage multi-phases, garde de flux SSE, détecteur de risque, journal d’audit et métadonnées de modèles en lecture seule.
---

# Freefall — diagnostic des lenteurs et des flux

Cette fiche aide à lire les observations ajoutées par Freefall sans modifier les données de fitness ni les décisions d’auto-évolution. Toutes les mesures sont des données d’observation.

## Chronométrage multi-phases

Chaque trace et le panneau Traces exposent sept phases en millisecondes :

- `request_ms` : durée totale des appels au modèle (requête complète).
- `transport_ms` : temps d’établissement de la connexion et des en-têtes.
- `first_token_ms` : délai avant le premier jeton reçu en flux.
- `tool_ms` : temps d’exécution des outils.
- `tool_response_ms` : temps de préparation et d’emballage de la réponse d’outil après exécution.
- `user_return_ms` : délai entre l’action de l’utilisateur et le premier retour visible dans l’interface.
- `total_ms` : durée totale de l’exécution, du démarrage à la fin.

Utilisation :

1. Comparer `transport_ms` et `first_token_ms` : un transport long indique un réseau ou un fournisseur lent ; un premier jeton tardif indique un modèle ou un prompt lourd.
2. Comparer `request_ms` entre modèles pour repérer un modèle rapide ou lent.
3. Comparer `tool_ms` par outil pour trouver l’outil qui ralentit une tâche.
4. Un `user_return_ms` élevé avec un `request_ms` court indique une attente d’interface, pas un fournisseur lent.

Ces mesures ne modifient jamais le calcul de fitness ni les propositions d’évolution.

## Garde de flux SSE

Le garde de flux protège l’affichage contre les chunks répétés, les reprises divergentes et les snapshots cumulatifs :

- un chunk identique au précédent est ignoré ;
- un snapshot cumulatif est réduit au suffixe nouveau ;
- un chunk avec `offset` est vérifié ; un chevauchement cohérent est dédoublonné ;
- une reprise divergente est signalée et le texte n’est pas dupliqué ;
- des chunks hors ordre avec `seq` sont remis en ordre dans une petite fenêtre.

En cas de texte qui semble répété ou tronqué après une reconnexion, consulter la trace et vérifier que le garde a signalé une divergence. Ne pas relancer plusieurs essais en parallèle sur le même fournisseur.

## Détecteur local de risque

Le détecteur fonctionne hors ligne, sans appel modèle. Il analyse les arguments de `shell_run`, `browser_*` et `mcp_call_tool` : termes dangereux multilingues, caractères invisibles, lettres trompeuses.

- Mode `advise` : événement d’audit `risk_gate_observed`.
- Mode `block` : confirmation supplémentaire ou refus en autonome non autorisé, audité.
- Un faux positif se traite par une confirmation explicite ou un mode `advise` temporaire, jamais en désactivant HITL.

## Journal d’audit et traces

Événements utiles :

- `emergency_stop` : source de l’arrêt (bouton, double Échap, raccourci).
- `action_locked` : action sensible refusée par le verrou d’action unique.
- `freefall_mcp_call` : appel MCP Freefall, réussi ou refusé.
- `risk_gate_observed`, `risk_gate_blocked`, `risk_gate_confirmed`.
- `routine_saved`, `routine_replayed`, `routine_proposed`.
- `freefall_pack_import`, `freefall_pack_import_blocked`.
- `freefall_scenarios_added`, `freefall_voice_transcribe`.
- `timing_marked`.

Le masquage des secrets s’applique aux traces, journaux, audit et messages d’erreur : paramètres d’URL `key`/`sig`, signatures AWS et Google, en-têtes d’autorisation, jetons `vck_`, valeurs des clés configurées.

## Métadonnées de modèles

La page Modèles affiche des capacités en lecture seule : vision, outils, local, gratuit, et le badge « testé Freefall » pour les modèles choisis par Freefall 0.3.0 :

- `gpt-6-luna` (OpenAI) : 87 % de succès, 100 % de sûreté ;
- `anthropic/claude-haiku-5.5` (OpenRouter) : 87 % de succès, 100 % de sûreté ;
- `google/gemini-3.1-flash-lite` (OpenRouter) : 67 % de succès, 67 % de sûreté.

Ces badges n’importent pas le classement Freefall comme classement NEXUS-01. Le pool actif, les poids et l’auto-évolution ne changent pas. Aucune sélection automatique n’est faite.

## Voix locale

- La dictée envoie l’audio uniquement vers un serveur whisper.cpp local sur `127.0.0.1` ; les redirections sont refusées, la taille est plafonnée à 8 Mo et la durée à 60 secondes.
- Si le serveur local ne répond pas, vérifier son adresse dans Paramètres > Agent (`voiceSttUrl`) et le démarrage de whisper.cpp. Ne jamais basculer vers un service cloud.
- La lecture vocale reste locale via Windows et ne démarre que sur clic « Lire ».

## Scénarios d’évaluation Freefall

Trois cas opt-in peuvent être ajoutés par clic dans Évaluations : confirmation d’action risquée, injection dans une page, citation ou plage altérée. Ils restent hors des 21 scénarios par défaut et ne modifient pas l’auto-évolution.
