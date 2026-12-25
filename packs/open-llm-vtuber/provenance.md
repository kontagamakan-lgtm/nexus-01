# Provenance du pack Open-LLM-VTuber

## Source analysée

- Dépôt source : `Open-LLM-VTuber/Open-LLM-VTuber`
- Licence : MIT, Copyright (c) 2025 Yi-Ting Chiu
- Branche analysée : `main`, commit `992309c0aa19845960228f880013d4685fde93b5`
- Version étiquetée observée : `v1.2.1`
- Analyse effectuée le 24 décembre 2026

## Fonctions du source étudiées

Voix temps réel, synthèse et reconnaissance vocales, interruption de parole,
perception par caméra, écran et captures, compagnon de bureau, expressions,
pensées internes, parole proactive, persistance de conversation, traduction de
synthèse, fournisseurs LLM, reconnaissance vocale et synthèse vocale, serveur
d’interface, personnages YAML, MCP et adaptateurs d’agents externes.

## Adaptation retenue

Les fonctions sont transposées en méthodes Markdown utilisant les capacités
locales existantes : Chat, Agent, pièces jointes, OCR, Snow Shot, documents,
voix locale sur clic (whisper.cpp local et Windows ou Chatterbox local),
routines, notifications, mémoire, MCP et confirmations humaines. Les contenus
sont rédigés en français et ne reprennent aucun asset du source.

## Vérifications prévues

- Audit d’extension des 9 éléments, sans script, sans outil exécutable et sans
  bloc de commande shell.
- Manifeste SHA-256 vérifié au chargement et épingles dans `pack-pins.json`.
- Import automatique au démarrage avec import manuel disponible dans la Revue.
- Source `open-llm-vtuber` distincte de l’auto-évolution.
- Aucun nouvel outil agent, aucun onglet et aucun scénario.
- Aucune mise à jour automatique du dépôt source n’est effectuée.

## Éléments explicitement écartés

Live2D et Cubism, modèles et assets d’exemple, fenêtre transparente et clic à
travers, VAD et micro permanent, streaming et interruption temps réel,
fournisseurs cloud et clés, téléchargement de modèles, scripts d’installation
et de mise à jour, serveur WebSocket, interface web autonome, Docker,
adaptateurs HumeAI, Letta et Mem0, mémoire externe automatique, personnages
YAML, fonds, images, sons, live Bilibili, caméra permanente et boucle autonome.
