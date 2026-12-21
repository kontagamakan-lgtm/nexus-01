---
name: test-parcours-playwright
title: Test de parcours avec Playwright MCP
description: Dérouler un parcours utilisateur local avec confirmation, assertions, preuves dans Captures et réseau simulé seulement si le profil le permet.
---
Méthode de test de parcours avec le serveur MCP externe `playwright` :

1. Vérifie avec `mcp_list_tools` (serveur `playwright`) les outils nécessaires : observation, interaction (`browser_click`, `browser_type`, `browser_fill_form`, `browser_select_option`, `browser_press_key`, `browser_hover`, `browser_handle_dialog`) et assertions si le profil `test-local` ou `recette-complete` est actif. Un profil lecture seule ne permet pas l’interaction.
2. Confirme le profil et l’origine : l’URL de départ doit être `http://` ou `https://` et figurer dans les origines autorisées (par défaut `127.0.0.1` et `localhost`). Chaque `mcp_call_tool` demande une confirmation humaine.
3. Commence par `browser_snapshot` pour obtenir les références d’éléments. Ne clique jamais à l’aveugle et n’utilise pas de coordonnées (`browser_mouse_*` est bloqué).
4. Déroule le parcours étape par étape : `browser_click`, `browser_type` ou `browser_fill_form`, `browser_select_option`, `browser_press_key`, puis `browser_snapshot` après chaque changement d’état important.
5. Vérifie le résultat avec les outils `--caps=testing` : `browser_verify_element_visible`, `browser_verify_text_visible`, `browser_verify_list_visible`, `browser_verify_value`, `browser_generate_locator`. Note chaque assertion réussie ou échouée sans l’arrondir.
6. Produis une preuve visuelle avec `browser_take_screenshot` sans nom de fichier : l’image est enregistrée dans `<dossier autorisé>/Captures/` avec le préfixe `playwright`, bornée et hachée SHA-256. Signale le chemin et l’empreinte.
7. Pour un test de panne ou d’API simulée, utilise le profil `recette-complete` avec `--caps=network` : `browser_route`, `browser_route_list`, `browser_unroute`, `browser_network_state_set`. Reviens à l’état normal avec `browser_unroute` et `browser_network_state_set` avant de conclure.
8. Avec `--caps=pdf`, `browser_pdf_save` écrit seulement dans `Captures/` (ou dans le dossier autorisé si un chemin explicite est fourni et validé). `browser_file_upload` n’envoie que des fichiers existants du dossier autorisé.
9. Le stockage (`--caps=storage`) reste désactivé par défaut et n’est permis qu’en session `--isolated` avec un compte de test. N’utilise jamais le profil personnel. N’appelle jamais `browser_run_code_unsafe`, `browser_evaluate`, les outils de vision ni `browser_webmcp_*`.
10. Termine par un rapport : scénario, étapes, résultats attendus et observés, captures dans `Captures/`, erreurs console ou réseau, éléments non testés.
