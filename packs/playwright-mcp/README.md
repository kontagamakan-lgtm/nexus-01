# Pack Playwright MCP (statique)

Ce pack fournit deux méthodes Markdown et deux commandes pour employer le serveur MCP
externe Playwright dans NEXUS-01 : audit d’interface et test de parcours avec preuves.
Aucun script, aucun asset et aucun nouvel outil agent ne sont inclus.

## Fichiers

- `skills/audit-ui-playwright.md` : audit d’interface en lecture seule ou contrôlée.
- `skills/test-parcours-playwright.md` : test de parcours local avec confirmation.
- `commands/audit-ui-playwright.md` : commande `/audit-ui-playwright`.
- `commands/test-parcours-playwright.md` : commande `/test-parcours-playwright`.
- `manifest.json` : manifeste déterministe avec empreintes SHA-256 des quatre fichiers.

## Utilisation

1. Dans **Paramètres → Serveurs MCP externes**, choisissez un profil Playwright
   (lecture seule, test local ou recette complète contrôlée), cliquez sur
   **Insérer le modèle Playwright MCP**, puis enregistrez.
2. Vérifiez que `@playwright/mcp` est installé dans `node_modules` et que le navigateur
   Chromium de Playwright est disponible pour votre session.
3. Onglet **Revue**, catalogue **Pack Playwright MCP**, importez les éléments au cas par cas
   ou importez la sélection. Chaque import est audité et épinglé par SHA-256.
4. Écrivez `/audit-ui-playwright <url>` ou `/test-parcours-playwright <parcours>`.

Chaque appel `mcp_call_tool` demande votre confirmation. Les captures renvoyées par MCP
sont enregistrées localement dans `<dossier autorisé>/Captures/` avec le préfixe `playwright`,
bornées et hachées SHA-256, sans base64 exposé au modèle. Le pack est une source distincte
de l’auto-évolution : aucune écriture dans les fichiers d’évolution.
