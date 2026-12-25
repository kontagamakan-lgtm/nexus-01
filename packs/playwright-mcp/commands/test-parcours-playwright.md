---
name: test-parcours-playwright
description: Teste un parcours utilisateur local avec Playwright MCP, assertions et captures locales dans Captures.
---
# Commande /test-parcours-playwright

Parcours demandé : {{prompt}}

Applique la compétence `test-parcours-playwright` si elle est installée, puis suis ce déroulé :

1. Vérifie le serveur MCP `playwright` avec `mcp_list_tools` et confirme que le profil actif autorise l’interaction (test local ou recette complète contrôlée). Sinon arrête-toi et indique le profil à insérer.
2. Pars d’une URL `http://` ou `https://` autorisée par le profil. Chaque `mcp_call_tool` demande confirmation.
3. Déroule les étapes avec `browser_snapshot`, `browser_click`, `browser_type`, `browser_fill_form`, `browser_select_option` et `browser_press_key`. Vérifie chaque résultat avec les outils `--caps=testing`.
4. Prends une capture de preuve avec `browser_take_screenshot` sans nom de fichier : elle reste dans `<dossier autorisé>/Captures/` avec le préfixe `playwright` et son empreinte SHA-256.
5. N’utilise le réseau simulé (`--caps=network`) que si le profil `recette-complete` est actif et remets l’état normal avant la fin. N’utilise jamais le stockage hors session `--isolated` avec compte de test, ni `browser_run_code_unsafe`, `browser_evaluate`, la vision ou WebMCP.
6. Rends le résultat étape par étape : attendu, observé, capture et empreinte, erreurs éventuelles, points non testés.
