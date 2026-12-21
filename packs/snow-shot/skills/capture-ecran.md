---
name: capture-ecran
title: Capture d’écran avec Snow Shot et OCR local
description: Vérifier Snow Shot, capturer vers le dossier autorisé, lancer l’OCR local puis résumer le résultat.
---
Procédure stable pour une capture d’écran avec Snow Shot (optionnel, externe) :

1. Vérifie que le serveur MCP `snow-shot` est configuré et actif avec `mcp_list_tools` (serveur `snow-shot`). Vérifie l’état avec `mcp_call_tool` et l’outil `snow_shot_mcp_status`. Si le serveur ou l’application manque, arrête-toi et demande à l’utilisateur d’ouvrir Snow Shot et d’activer MCP dans ses paramètres.
2. Choisis la cible : écran principal (`current_monitor`) ou fenêtre active (`focused_window`). Demande une confirmation humaine avant tout appel `mcp_call_tool`.
3. Capture avec `snow_shot_screenshot_direct_capture` : `output: "save"`, `format: "png"`, `automatic_path: false`, et un `path` dans `<dossier autorisé>/Captures/`. N’utilise jamais un chemin hors du dossier autorisé ni `automatic_path: true`.
4. Pour une zone, des annotations ou une capture longue, utilise les outils `snow_shot_screenshot_begin`, `set_selection`, `apply_annotations`, `render`/`save`, `finish`, ou `snow_shot_screenshot_scrolling` et `scroll_once`. Reste dans `Captures/` et confirme chaque appel.
5. Lance l’OCR local : soit `ocr_image` (Tesseract, moteur par défaut), soit pour un choix manuel `snow_shot_document_open` puis `snow_shot_document_recognize` (`kind: "text"`), attends `snow_shot_job_get` jusqu’à `completed`, lis le résultat avec `snow_shot_document_export_recognition` et ferme avec `snow_shot_document_close`. Ne demande jamais de traduction ni d’IA en ligne.
6. Résume le texte reconnu, indique le chemin du fichier dans `Captures/` et son empreinte SHA-256 si disponible. Si l’OCR échoue, signale-le sans inventer de contenu.
7. N’utilise jamais les outils bloqués : réglages, identifiants, mises à jour, import/export de configuration, suppression d’historique, nettoyage du stockage, traduction en ligne. L’enregistrement d’écran reste désactivé par défaut, avec confirmation obligatoire s’il est explicitement autorisé.
