# Pack API publiques (statique)

Ce pack fournit un annuaire distillé d’API publiques sans clé et en HTTPS, une méthode de
vérification, une méthode de consommation avec `web_fetch` et deux commandes pour NEXUS-01.
Aucun script, aucun asset et aucun nouvel outil agent ne sont inclus. Aucune synchronisation
automatique avec GitHub n’est effectuée.

## Fichiers

- `skills/api-publiques-dev-data.md` : 23 API pour le développement, les données ouvertes, la sécurité et les jeux de test.
- `skills/api-publiques-science-societe.md` : 24 API pour les sciences, la santé, les données publiques, les livres, la presse et l’environnement.
- `skills/api-publiques-quotidien.md` : 27 API pour la météo, le change, le géocodage, les transports, l’alimentation, le calendrier et l’emploi.
- `skills/methode-api-publique.md` : vérifier le besoin, la documentation, HTTPS, l’accès sans clé, les quotas, la licence et les données personnelles.
- `skills/consommer-api-publique.md` : limites réelles de `web_fetch` (GET, HTTPS public, aucun en-tête, aucun POST, aucun secret) et extraction du JSON.
- `commands/api-publique.md` : commande `/api-publique` pour proposer deux ou trois API adaptées.
- `commands/verifier-api.md` : commande `/verifier-api` pour contrôler une API avant intégration.
- `manifest.json` : manifeste déterministe avec empreintes SHA-256 des sept fichiers importables (version 1.6.0).
- `verification-2026-12-21.md` : note de vérification datée des 87 API testées : 74 exploitables, 13 en échec ou non exploitables, 13 API retirées ; 19 API auparavant bloquées par `robots.txt` remises après suppression du contrôle, DuckDuckGo Instant Answer exploitée après autorisation du type `application/x-javascript` pour un JSON valide ; limites détaillées.
- `NOTICE.md`, `LICENSE` et `provenance.md` : attribution, licence MIT du catalogue source et provenance datée.

## Contenu de l’annuaire

Les 74 entrées ont été sélectionnées dans le README du dépôt public-apis consulté le
21 décembre 2026, uniquement lorsque la source indiquait Auth=No et HTTPS=Yes. Les 87 API
initialement retenues ont été testées avec `web_fetch` ; 13 API en échec ou non exploitables
ont été retirées. Le contrôle `robots.txt` a été supprimé de `web_fetch` le 21 décembre 2026 :
les 19 API auparavant bloquées uniquement pour ce motif qui fonctionnent ont été remises
(Common Crawl et Calendrier Tempo étaient déjà remises). DuckDuckGo Instant Answer est
exploitée depuis que `web_fetch` accepte le type `application/x-javascript` pour un objet ou
un tableau JSON valide (appel réel réussi, réponse tronquée à 900 caractères). Chaque ligne
comporte le nom, le lien vers la documentation, une description en français, les colonnes
Auth, HTTPS, CORS et une remarque. La licence MIT du catalogue ne couvre pas les données
servies par chaque API : vérifier les conditions, la licence et l’attribution propres à
chaque service. La version 1.6.0 du 21 décembre 2026 applique ces retraits, ces remises et
cette autorisation, et reporte les échecs et limites observés dans les remarques des trois
fiches ; la note `verification-2026-12-21.md` donne le détail du test et des limites, dont
le budget OpenAlex de 0,10 $ par jour sans clé.

## Utilisation

1. Onglet **Revue**, catalogue **Pack API publiques**, importez les éléments au cas par cas
   ou sélectionnez-les puis cliquez sur **Importer la sélection**. Chaque import est audité
   (`public_apis_import`) et épinglé par SHA-256 dans `pack-pins.json`.
2. L’agent consulte les fiches avec `skill_read` et son paramètre `query` (recherche BM25 en
   lecture seule, déjà présente). Aucun nouvel outil de recherche n’est ajouté.
3. Écrivez `/api-publique <besoin>` pour chercher dans l’annuaire et vérifier les
   documentations, ou `/verifier-api <api>` pour contrôler une API avant intégration.
4. Les appels réels passent par l’outil existant `web_fetch` : GET uniquement, HTTPS public,
   sans en-tête personnalisé, sans POST et sans secret.

Le pack est une source `public-apis` distincte de l’auto-évolution : aucune écriture dans
les fichiers d’évolution, aucune entrée existante écrasée, limite de 20 éléments par import.
Toujours 62 outils, 12 onglets et 21 scénarios par défaut.
