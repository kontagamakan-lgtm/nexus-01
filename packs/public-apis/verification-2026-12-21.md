# Note de vérification datée — 21 décembre 2026

## Cadre du test

- Outil : `web_fetch` réel de NEXUS-01 (`electron/web-tools.cjs`, `createWebTools()`), appels séquentiels avec une pause de 350 ms.
- Contraintes : GET uniquement, HTTPS public, sans clé, sans en-tête personnalisé, `robots.txt` actif, `maxChars` fixé à 900 pour cet essai (valeur par défaut de l’outil : 6 000).
- Échantillon : 32 endpoints documentés répartis sur les trois annuaires du pack (87 API au catalogue). Ce test n’est pas exhaustif.
- Date : 21 décembre 2026.

## Bilan

- 16 endpoints ont renvoyé des données exploitables : JSONPlaceholder, DummyJSON, OSV, EPSS, Shodan InternetDB, World Bank, EndOfLife.date, crates.io, OpenAlex, Crossref, Europe PMC, GBIF, DataCite, Frankfurter, UK Bank Holidays et GeoJS.
- 16 endpoints étaient en échec ou non exploitables : 13 refus pour `robots.txt`, 1 API dépréciée, 1 réponse HTTP 429 et 1 réponse HTTP 500.
- 9 réponses ont été tronquées à 900 caractères par la limite volontaire de l’essai : DummyJSON, OSV, EndOfLife.date, crates.io, OpenAlex, Crossref, Europe PMC, DataCite et UK Bank Holidays.

## Limites reportées dans les fiches

### API bloquées par `robots.txt` (13)

Message de l’outil : « Cette page est interdite par robots.txt. » Le contrôle a lieu avant l’appel réseau à l’API.

| Fiche | API | Endpoint testé |
| --- | --- | --- |
| Développement et données | Agify.io | `https://api.agify.io/?name=Paul` |
| Science et société | arXiv | `https://export.arxiv.org/api/query?search_query=all:electron&max_results=1` |
| Science et société | iNaturalist | `https://api.inaturalist.org/v1/observations?per_page=1` |
| Science et société | Open Library | `https://openlibrary.org/search.json?q=lord+of+the+rings&limit=1` |
| Science et société | RCSB PDB | `https://data.rcsb.org/rest/v1/core/entry/1CRN` |
| Science et société | Solar System OpenData | `https://api.le-systeme-solaire.net/rest/bodies/earth` |
| Science et société | Sunrise and Sunset | `https://api.sunrise-sunset.org/json?lat=48.8566&lng=2.3522` |
| Vie quotidienne | adresse.data.gouv.fr | `https://api-adresse.data.gouv.fr/search/?q=8%20bd%20du%20port&limit=1` |
| Vie quotidienne | Nager.Date | `https://date.nager.at/api/v3/PublicHolidays/2026/FR` |
| Vie quotidienne | Nominatim | `https://nominatim.openstreetmap.org/search?q=Tour%20Eiffel&format=json&limit=1` |
| Vie quotidienne | Open Food Facts | `https://world.openfoodfacts.org/api/v2/product/3017620422003.json` |
| Vie quotidienne | Open-Meteo | `https://api.open-meteo.com/v1/forecast?latitude=48.8566&longitude=2.3522&current=temperature_2m` |
| Vie quotidienne | US Weather | `https://api.weather.gov/points/38.8894,-77.0352` |

### Autres limites reportées

- **REST Countries** : `https://restcountries.com/v3.1/name/france?fields=name,capital,currencies` a répondu HTTP 200 avec `success: false`. Message : « This API version has been deprecated. Please visit https://restcountries.com/docs/countries/legacy-api-deprecation to migrate to our new version (v5). » La fiche demande de migrer vers la v5.
- **Semantic Scholar** : `https://api.semanticscholar.org/graph/v1/paper/search?query=climate&limit=1` a répondu HTTP 429 sans clé (« Le site a répondu 429. »).
- **OpenAlex** : `https://api.openalex.org/works?search=climate&per-page=1` a répondu HTTP 200 avec un avertissement : sans clé, la requête partage un budget gratuit de 0,10 $ par jour avec les autres requêtes de la même IP. La fiche signale ce plafond et recommande une clé dédiée.

### Observation ponctuelle non reportée dans la fiche

- **UK Carbon Intensity** : `https://api.carbonintensity.org.uk/intensity` a répondu HTTP 500 (« Le site a répondu 500. »). Erreur serveur possiblement temporaire, non reportée dans la fiche source ; à revérifier.
