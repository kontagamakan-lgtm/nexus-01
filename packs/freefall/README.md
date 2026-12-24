# Pack Freefall

Adaptation française des méthodes et garde-fous Freefall 0.3.0
(`walidboulanouar/freefall`, MIT, © 2026 Freefall contributors). Le pack
contient trois compétences et deux commandes Markdown pour encadrer l’usage de
Freefall avec NEXUS-01 : dry-run d’abord, mode Background, confirmations
humaines, double Échap, secrets, injections, routines plafonnées à 40 étapes,
détecteur local de risque, garde de flux SSE, chronométrage et métadonnées de
modèles en lecture seule.

- Synchronisé automatiquement au démarrage de NEXUS-01 ; import manuel
  toujours disponible depuis l’onglet **Revue**, catalogue **Pack Freefall**,
  pour réimporter ou réparer un élément, sans jamais écraser une entrée
  existante. En cas de doublon entre packs, le premier garde son nom et le
  second reçoit un alias suffixé par sa source ; si le nom est déjà pris par
  l’auto-évolution, l’entrée existante est conservée et le pack reçoit un
  alias suffixé par sa source. Les deux versions restent lisibles.
- Aucun script, aucun asset, aucun hook, aucun serveur MCP, aucun outil agent,
  aucun onglet et aucun scénario ajouté. NEXUS-01 garde 62 outils agent et
  12 onglets.
- Source `freefall` distincte de l’auto-évolution : aucune entrée existante
  n’est écrasée.
- Manifeste SHA-256 vérifié à l’affichage et à l’import ; chaque import est
  épinglé dans `pack-pins.json` (`pack: freefall`) et audité
  (`freefall_pack_import` ou `freefall_pack_import_blocked`).
- Aucune synchronisation GitHub automatique. L’application Freefall reste
  externe et s’installe séparément ; NEXUS-01 ne l’embarque pas.

## Fichiers importables

- `skills/freefall-securite.md` : cadrage des actions sensibles, arrêt
  d’urgence, secrets, injections, outils MCP Freefall, détecteur de risque,
  routines et dictée locale.
- `skills/freefall-automatisation.md` : routines sûres de 40 étapes maximum,
  sans secret ni valeur brute, validation humaine avant enregistrement et
  avant rejeu.
- `skills/freefall-diagnostic.md` : chronométrage multi-phases, garde de flux
  SSE, journal d’audit, métadonnées de modèles en lecture seule et voix locale.
- `commands/freefall-plan.md` : commande `/freefall-plan`, courte et de
  description étroite. Elle charge `freefall-securite` avec `skill_read` et ne
  donne aucun droit nouveau.
- `commands/freefall-verifier.md` : commande `/freefall-verifier`, qui charge
  `freefall-securite` puis `freefall-diagnostic` et vérifie une demande ou un
  résultat sans action réelle.

## Documentation non importable

- `README.md`, `NOTICE.md`, `provenance.md` et `LICENSE` : provenance, limites,
  attribution et licence MIT d’origine.

## Synchronisation, import manuel et contexte

1. Onglet **Revue**, catalogue **Pack Freefall**.
2. Cocher les éléments voulus, puis cliquer sur **Importer**.
3. Le manifeste est vérifié avant l’import. Une entrée de même nom déjà
   présente est conservée et signalée ; elle n’est jamais écrasée.
4. L’import est audité et épinglé. Pour mettre à jour après revue, utiliser
   `allowRepin`.

## Limites

- Le pack est une documentation d’usage : il ne bloque, n’exécute et ne
  contrôle rien par lui-même. Les garde-fous réels sont dans le processus
  principal Electron (arrêt d’urgence, verrou d’action, détecteur de risque,
  masquage des secrets, MCP en liste blanche, routines validées par l’humain).
- Les scénarios d’évaluation Freefall sont opt-in et ajoutés par clic dans
  Évaluations ; ils restent hors des 21 scénarios par défaut.
