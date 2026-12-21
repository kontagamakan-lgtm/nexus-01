# Pack Playwright MCP — NEXUS-01

Contenu original écrit pour NEXUS-01 : deux compétences Markdown et deux commandes Markdown
statiques, sans script exécutable, sans hook et sans code repris de Playwright MCP.

Playwright MCP reste un serveur externe distinct, édité par Microsoft Corporation sous licence
Apache-2.0. Il n’est pas intégré au pack ; l’intégration passe uniquement par le serveur MCP
externe déclaré dans `mcpServers` et par le paquet npm `@playwright/mcp`.

Ces fichiers ne donnent aucun droit supplémentaire à l’agent. Les appels MCP demandent une
confirmation humaine. La politique NEXUS-01 bloque toujours `browser_run_code_unsafe`,
`browser_evaluate`, les outils de vision et les outils WebMCP non prévus, contrôle les chemins
et les arguments, et n’autorise le stockage qu’en session isolée avec `--caps=storage`.
