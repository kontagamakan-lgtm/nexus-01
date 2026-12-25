---
name: capture-ecran
description: Capture l’écran ou la fenêtre active avec Snow Shot, enregistre dans Captures, lance l’OCR local puis résume.
---
# Commande /capture-ecran

Capture demandée : $ARGUMENTS

Applique la compétence `capture-ecran` si elle est installée, puis suis ce déroulé :

1. Vérifie le serveur MCP `snow-shot` avec `mcp_list_tools`, puis `snow_shot_mcp_status`. S’il manque, indique comment configurer Snow Shot sans l’installer à sa place.
2. Capture l’écran principal ou la fenêtre active avec `snow_shot_screenshot_direct_capture` (`output: "save"`, `format: "png"`, `automatic_path: false`) vers un fichier de `<dossier autorisé>/Captures/`. Chaque appel MCP demande confirmation.
3. Lance l’OCR local avec `ocr_image` (Tesseract par défaut). N’utilise l’OCR Snow Shot que si l’utilisateur le demande explicitement, sans traduction ni service en ligne.
4. Résume le texte reconnu, donne le chemin relatif du fichier et signale toute erreur ou absence de texte.
5. N’appelle aucun outil sensible (réglages, identifiants, mises à jour, import/export, historique, nettoyage, traduction). L’enregistrement d’écran reste désactivé par défaut.
