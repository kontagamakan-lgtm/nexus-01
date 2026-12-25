---
name: audit-ui-playwright
title: Audit UI avec Playwright MCP
description: Auditer une page par arbre d’accessibilité, console, réseau et captures locales, sans interaction non confirmée ni outil dangereux.
---
Méthode d’audit d’interface avec le serveur MCP externe `playwright` :

1. Vérifie avec `mcp_list_tools` (serveur `playwright`) que les outils d’observation sont exposés : `browser_navigate`, `browser_snapshot`, `browser_find`, `browser_take_screenshot`, `browser_console_messages`, `browser_network_requests`, `browser_network_request`, `browser_tabs`, `browser_resize`, `browser_close`. Si le serveur ou les outils manquent, arrête-toi et indique le profil Playwright à insérer dans **Paramètres → Serveurs MCP externes**.
2. Choisis une URL `http://` ou `https://` conforme aux origines autorisées du profil (par défaut `127.0.0.1` et `localhost`). Demande une confirmation humaine avant chaque `mcp_call_tool`.
3. Navigue avec `browser_navigate`, puis lis la structure avec `browser_snapshot` et `browser_find`. Utilise `browser_wait_for` si un état asynchrone est attendu.
4. Prends une capture avec `browser_take_screenshot` sans nom de fichier : NEXUS-01 l’enregistre dans `<dossier autorisé>/Captures/` avec le préfixe `playwright`, la borne et la hache SHA-256. Ne demande jamais de base64 dans la réponse et n’écris jamais hors de `Captures/`.
5. Consulte `browser_console_messages` et `browser_network_requests` (puis `browser_network_request` ciblé) pour distinguer erreurs, avertissements et requêtes en échec. Ne fabrique aucune conclusion sans preuve observée.
6. Si le profil active `--caps=testing`, appuie les constats avec `browser_verify_element_visible`, `browser_verify_text_visible`, `browser_verify_list_visible`, `browser_verify_value` ou `browser_generate_locator`. Avec `--caps=config`, `browser_get_config` confirme le mode isolé, les origines et les délais.
7. Classe les constats par gravité : blocage, accessibilité, lisibilité, cohérence visuelle, performance perçue. Pour chaque constat, cite l’élément ou le texte observé, l’outil employé et le chemin de la capture dans `Captures/`.
8. N’appelle jamais `browser_run_code_unsafe`, `browser_evaluate`, les outils de vision par coordonnées, `browser_webmcp_*` ni un outil de stockage hors session isolée. Ne clique pas et ne saisis rien dans un profil lecture seule.
9. Termine par un rapport court : périmètre, preuves, problèmes vérifiés, points non vérifiés et prochaine action proposée.
