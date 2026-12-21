# Pack Hex (statique)

Ce pack fournit une procédure stable pour lire les réunions locales Hex avec NEXUS-01, sans script exécutable et sans installer Hex.

## Fichiers

- `skills/reunion-hex.md` : compétence à importer via **Compétences → Importer**.
- `commands/reunion-hex.md` : commande `/reunion-hex` à importer via **Commandes → Importer**.
- `commands/chercher-hex.md` : commande `/chercher-hex` à importer via **Commandes → Importer**.

## Utilisation

1. Installez et ouvrez Hex vous-même, avec un modèle local déjà installé. NEXUS-01 ne télécharge rien.
2. Dans NEXUS-01, onglet **Serveurs MCP externes**, cliquez sur **Insérer le modèle Hex** : l’entrée s’ajoute aux serveurs existants sans les remplacer. Vérifiez `name: "hex"`, `command: "hex"`, `args: ["mcp"]`, puis enregistrez.
3. Le panneau **Documents et OCR → Hex** montre le statut (Hex absent, Hex prêt, modèle manquant). Importez les fichiers Markdown ci-dessus.
4. Écrivez `/reunion-hex <identifiant ou recherche>` ou `/chercher-hex <sujet>` dans la conversation.

## Garde-fous

- MCP Hex est strictement lecture seule. Seuls `list_meetings`, `search_transcripts`, `get_transcript`, `get_meeting_notes` et `get_chapters` sont autorisés, même avec `allowedTools: ["*"]`.
- Chaque appel MCP demande une confirmation humaine.
- L’agent ne lit jamais directement `%APPDATA%\hex` et ne lance jamais l’enregistrement d’une réunion.
- Les imports de réunions, de dictées, d’historique et de captures `.hexannotation` se font par clic humain dans le panneau Hex.
- `mcpServers` et le glossaire `.hexwords` peuvent être modifiés par l’auto-évolution ; l’export du fichier `.hexwords` reste manuel.

Hex reste optionnel et externe. Aucun code Hex n’est copié dans NEXUS-01. Vérifiez la licence de Hex directement auprès de son projet.
