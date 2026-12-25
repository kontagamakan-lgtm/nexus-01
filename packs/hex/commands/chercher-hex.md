---
name: chercher-hex
description: Cherche une décision, un nom ou une action dans les réunions Hex et cite les passages avec plage horaire.
---
# Commande /chercher-hex

Recherche demandée : $ARGUMENTS

Applique la compétence `reunion-hex` si elle est installée, puis suis ce déroulé :

1. Vérifie le serveur MCP `hex` avec `mcp_list_tools` (serveur `hex`). S’il est absent, indique le panneau **Documents et OCR → Hex** et le bouton **Insérer le modèle Hex**. Ne lance jamais d’installation ou de mise à jour de Hex.
2. Cherche avec `search_transcripts` (liste blanche stricte, lecture seule), après confirmation humaine. Si besoin, précise la réunion avec `list_meetings`, puis lis le contexte avec `get_transcript`, `get_meeting_notes` ou `get_chapters`.
3. Pour chaque résultat, donne l’identifiant de la réunion, le titre, la plage horaire `[HH:MM:SS à HH:MM:SS]`, le locuteur et la source si fournis. Classe les résultats du plus pertinent au moins pertinent.
4. Réponds en français simple. Si rien ne correspond ou si Hex est absent, dis-le sans inventer. N’utilise jamais d’outil hors liste blanche et ne lis pas `%APPDATA%\hex` directement.
5. Pour indexer les réunions dans la recherche documentaire NEXUS, rappelle l’import humain dans le panneau Hex. Aucune synchronisation automatique.
