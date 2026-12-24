# Pack Open-LLM-VTuber pour NEXUS-01

Adaptation française, en Markdown seul, des concepts utiles de
`Open-LLM-VTuber/Open-LLM-VTuber` (MIT, Copyright (c) 2025 Yi-Ting Chiu,
commit analysé `992309c0aa19845960228f880013d4685fde93b5`, version source
`v1.2.1`). Le pack contient 9 éléments : 5 compétences et 4 commandes.

Il relie les idées de compagnon vocal, de présence, de perception consentie et
de parole proactive aux fonctions locales déjà présentes dans NEXUS-01 : Chat,
voix locale sur clic (whisper.cpp local et lecture Windows ou Chatterbox locale),
pièces jointes, OCR, Snow Shot, documents, routines, notifications, mémoire
projet, cerveau Obsidian, MCP existants et confirmations humaines.

## Éléments

| Élément | Type | Rôle |
| --- | --- | --- |
| `methode-open-llm-vtuber` | compétence | Point d’entrée, principes, limites et choix des autres compétences. |
| `compagnon-vocal` | compétence | Dicter, répondre et lire localement, avec interruption immédiate de la lecture. |
| `compagnon-presence` | compétence | Fiche de personnage, texte parlé, note interne et émotion sobre, sans avatar. |
| `compagnon-perception` | compétence | Analyser uniquement les écrans, images ou documents joints ou capturés par l’utilisateur. |
| `compagnon-proactif` | compétence | Cadrer une présence proactive avec les routines et notifications existantes. |
| `/compagnon` | commande | Créer ou réviser une fiche de compagnon et son cadre de limites. |
| `/compagnon-voix` | commande | Préparer un échange vocal local et vérifier les prérequis. |
| `/compagnon-ecran` | commande | Décrire et analyser un contenu visuel fourni ou capturé sur clic. |
| `/compagnon-pauses` | commande | Proposer une routine ou une notification avec horaires calmes et accord explicite. |

## Synchronisation et auto-évolution

Le pack est synchronisé automatiquement au démarrage de NEXUS-01 avec import
manuel toujours disponible dans l’onglet **Revue**. Le module
`electron/open-llm-vtuber-pack.cjs` gère liste, manifeste SHA-256, épingles dans
`pack-pins.json`, audit `open_llm_vtuber_import` et
`open_llm_vtuber_import_blocked`, et refuse d’écraser une entrée existante. La
source `open-llm-vtuber` est distincte de l’auto-évolution : le pack ne lit ni
ne modifie `evolution.json`, ne crée aucun outil agent, aucun onglet et aucun
scénario. Aucune synchronisation GitHub automatique n’a lieu et aucun fichier
du pack ne s’exécute. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.

## Ce qui est retiré d’Open-LLM-VTuber

- Moteur et modèles Live2D, SDK Cubism, expressions Live2D et assets d’exemple :
  leur licence est séparée de la licence MIT et propriétaire.
- Fenêtre de bureau transparente, mode pet, clic à travers la fenêtre et
  contrôle global de la souris.
- Détection d’activité vocale, micro permanent, streaming audio, interruption
  temps réel et file d’attente audio.
- Fournisseurs cloud de LLM, de reconnaissance vocale et de synthèse vocale,
  clés d’API, téléchargement de modèles, scripts d’installation et de mise à
  jour.
- Serveur WebSocket, interface web autonome, Docker et déploiement cloud.
- Adaptateurs d’agents externes tels que HumeAI, Letta ou Mem0, et mémoire
  externe automatique.
- Personnages YAML d’exemple, fonds, images, sons, live Bilibili et scénarios
  de démonstration.
- Caméra permanente, capture d’écran automatique, parole proactive sans accord
  et boucle autonome.

## Limites

Le compagnon se présente comme une aide logicielle locale, pas comme une
personne. Il ne crée pas de dépendance affective, n’utilise pas la culpabilité
ni l’urgence artificielle, et ne prétend ni voir ni entendre sans action
explicite de l’utilisateur. Les secrets visibles dans une capture ou une
transcription doivent être signalés puis masqués avant analyse.
