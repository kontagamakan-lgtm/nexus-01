---
name: audit-ui-playwright
description: Audit d’une page avec Playwright MCP en lecture contrôlée, preuves dans Captures et rapport court.
---
# Commande /audit-ui-playwright

Cible de l’audit : {{prompt}}

Applique la compétence `audit-ui-playwright` si elle est installée, puis suis ce déroulé :

1. Vérifie le serveur MCP `playwright` avec `mcp_list_tools`. Contrôle que l’URL cible est en `http://` ou `https://` et dans les origines autorisées du profil.
2. Navigue avec `browser_navigate`, lis la page avec `browser_snapshot` et `browser_find`, puis observe `browser_console_messages` et `browser_network_requests`. Chaque appel `mcp_call_tool` demande confirmation.
3. Prends une capture avec `browser_take_screenshot` sans nom de fichier : elle est enregistrée dans `<dossier autorisé>/Captures/` avec le préfixe `playwright`, hachée SHA-256, sans base64 exposé.
4. Appuie les constats avec les outils `--caps=testing` disponibles, sans inventer de résultat. Ne clique pas et ne saisis rien.
5. N’appelle jamais `browser_run_code_unsafe`, `browser_evaluate`, les outils de vision, WebMCP ou le stockage.
6. Rends un rapport court : constats classés, preuves et chemins dans `Captures/`, points non vérifiés.
