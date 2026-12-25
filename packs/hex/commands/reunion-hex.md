---
name: reunion-hex
description: Cherche une réunion Hex locale, cite l’identifiant et la plage horaire, puis résume dans une note proposée.
---
# Commande /reunion-hex

Demande : $ARGUMENTS

Applique la compétence `reunion-hex` si elle est installée, puis suis ce déroulé :

1. Vérifie le serveur MCP `hex` avec `mcp_list_tools` (serveur `hex`). S’il manque, indique **Documents et OCR → Hex** et **Insérer le modèle Hex** dans les paramètres MCP. N’installe jamais Hex et ne le mets jamais à jour.
2. Utilise uniquement `list_meetings`, `search_transcripts`, `get_transcript`, `get_meeting_notes` et `get_chapters`, avec confirmation humaine pour chaque appel. Reste en lecture seule : aucun démarrage ou arrêt d’enregistrement, aucune lecture directe de `%APPDATA%\hex`.
3. Si la demande contient un identifiant de réunion, ouvre `get_meeting_notes`, `get_chapters` et `get_transcript`. Sinon, liste les réunions puis cherche le passage avec `search_transcripts`.
4. Cite chaque élément utile avec l’identifiant, le titre et la plage horaire `[HH:MM:SS à HH:MM:SS]`, le locuteur et la source `micro` ou `système` si disponibles.
5. Résume les décisions, actions, responsables et questions ouvertes. Propose une note Obsidian avec les références ; ne l’écris qu’après confirmation humaine. Si aucun résultat, dis-le clairement sans inventer.
6. Rappelle que l’import complet, les sous-titres SRT/VTT et l’historique passent par le panneau Hex sur clic humain, sans synchronisation automatique.
