# Pack Snow Shot (statique)

Ce pack fournit une procédure stable de capture d’écran avec Snow Shot, sans script exécutable.

## Fichiers

- `skills/capture-ecran.md` : compétence à importer via **Compétences → Importer**.
- `commands/capture-ecran.md` : commande `/capture-ecran` à importer via **Commandes → Importer**.

## Utilisation

1. Installez et ouvrez Snow Shot, puis activez MCP dans ses paramètres.
2. Dans NEXUS-01, onglet **Serveurs MCP externes**, cliquez sur **Insérer le modèle Snow Shot** :
   l’entrée s’ajoute aux serveurs existants sans les remplacer. Adaptez le chemin de
   `snow-shot-mcp.exe` puis enregistrez.
3. Importez les deux fichiers Markdown ci-dessus.
4. Écrivez `/capture-ecran <cible et besoin>` dans la conversation.

Snow Shot reste optionnel et externe. Aucun code Snow Shot n’est copié dans NEXUS-01.
Les images restent dans `<dossier autorisé>/Captures/`. Tesseract reste l’OCR par défaut.
L’enregistrement d’écran est désactivé par défaut et les outils sensibles sont bloqués.
