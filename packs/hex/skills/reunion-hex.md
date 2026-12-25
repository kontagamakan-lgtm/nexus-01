---
name: reunion-hex
title: Chercher et résumer une réunion Hex
description: Chercher une réunion locale Hex via MCP en lecture seule, citer l’identifiant et la plage horaire, puis préparer une note.
---
Procédure stable pour lire une réunion locale Hex avec le serveur MCP `hex` (optionnel, externe, lecture seule) :

1. Vérifie que le serveur MCP `hex` est configuré avec `mcp_list_tools` (serveur `hex`). Si Hex manque, arrête-toi et demande à l’utilisateur d’ouvrir Hex, d’installer un modèle local et d’utiliser **Insérer le modèle Hex** dans NEXUS-01. N’installe jamais Hex et ne cherche jamais à le mettre à jour.
2. N’appelle que les outils autorisés : `list_meetings`, `search_transcripts`, `get_transcript`, `get_meeting_notes` et `get_chapters`. Tout autre outil Hex est refusé par la liste blanche. Chaque appel `mcp_call_tool` demande une confirmation humaine.
3. Pour retrouver une réunion, utilise d’abord `list_meetings` si l’identifiant est inconnu, puis `search_transcripts` avec des mots-clés précis. Ouvre ensuite `get_meeting_notes`, `get_chapters` ou `get_transcript` selon le besoin. Ne lis jamais directement `%APPDATA%\hex` et ne lance aucune commande d’enregistrement, d’import ou de suppression.
4. Cite toujours l’identifiant de la réunion, son titre et la plage horaire du passage, par exemple `[00:12:30 à 00:13:05]`, avec le locuteur s’il est fourni. Si aucun passage ne correspond, dis-le sans inventer de contenu.
5. Prépare un résumé court : décisions, actions, responsables et questions ouvertes, chaque point lié à sa plage horaire. Propose une note Obsidian seulement si l’utilisateur la demande ; l’écriture dans le cerveau ou dans un fichier passe par une action normale avec confirmation.
6. Pour conserver la réunion complète ou des sous-titres, indique à l’utilisateur d’utiliser le panneau **Documents et OCR → Hex** : import humain de la réunion, export SRT ou VTT. Aucune synchronisation automatique n’est autorisée.
