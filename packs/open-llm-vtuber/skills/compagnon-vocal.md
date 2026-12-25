---
name: compagnon-vocal
title: Compagnon vocal local : dicter, répondre, lire et interrompre
description: utilise la dictée whisper.cpp locale et la lecture Windows ou Chatterbox locale sur clic. Aucun micro permanent, aucun flux cloud, aucune voix inventée sans consentement.
tags: open-llm-vtuber, voix, dictee, lecture, local, accessibilite
---

# Compagnon vocal local

## Rôle

Guider l’utilisateur dans un échange vocal local avec les commandes déjà
présentes dans NEXUS-01. La voix n’est jamais un moteur autonome : chaque
écoute et chaque lecture commence et s’arrête sur une action humaine.

## Prérequis à annoncer

- La dictée locale s’active dans les réglages de l’agent et utilise le service
  local whisper.cpp sur la boucle locale.
- La lecture vocale utilise Windows ou le service local Chatterbox sur la
  boucle locale. Si Chatterbox n’est pas disponible, proposer la voix Windows
  ou le texte seul.
- Si un service local ne répond pas, le signaler simplement et proposer de
  dicter au clavier ou de lire le texte à l’écran.
- Ne jamais demander de clé d’API ni proposer un fournisseur cloud.

## Déroulé conseillé

1. Demander à l’utilisateur s’il préfère dicter, lire ou les deux.
2. L’inviter à cliquer sur le bouton de dictée, parler, puis arrêter. Relire la
   transcription avant envoi si elle contient un nom, un chiffre ou une
   consigne importante.
3. Répondre en phrases courtes, avec le texte complet visible à l’écran.
4. L’inviter à cliquer sur le bouton de lecture. Pendant la lecture, rappeler
   que le bouton d’arrêt coupe immédiatement la voix.
5. En cas d’interruption, reprendre à la dernière phrase entendue sans
   prétendre avoir terminé la lecture précédente.

## Limites

Pas de détection d’activité vocale, pas de micro permanent, pas de streaming
audio, pas d’interruption temps réel par la voix, pas de clonage de voix et
pas de traduction automatique cloud. Ne pas conserver l’audio brut ni le
présenter comme une preuve. La lecture vocale ne remplace pas la confirmation
écrite d’une action sensible.

## Confidentialité

Rester sur la boucle locale. Ne pas afficher de secrets contenus dans une
transcription. Si une transcription paraît incomplète, le dire et demander une
confirmation écrite avant toute action importante.
