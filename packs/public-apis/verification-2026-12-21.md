# Note de vérification datée — 21 décembre 2026

## Cadre du test

- Outil : `web_fetch` réel de NEXUS-01 (`electron/web-tools.cjs`, `createWebTools()`), appels séquentiels avec une pause de 350 ms.
- Contraintes : GET uniquement, HTTPS public, sans clé, sans en-tête personnalisé, sans contrôle `robots.txt` (le contrôle a été supprimé de `web_fetch` le 21 décembre 2026 à la demande de l’utilisateur), `maxChars` fixé à 900 pour cet essai (valeur par défaut de l’outil : 6 000).
- Couverture : les 87 API des trois annuaires du pack (26 développement et données, 29 science et société, 32 vie quotidienne), chaque API sur au moins un endpoint documenté.
- Déroulement : le 21 décembre 2026, un premier passage de 32 endpoints, un second passage sur les 55 API restantes (56 URL, deux endpoints pour AllRatesToday), puis un troisième passage sur les 21 API auparavant bloquées par `robots.txt` (20 retirées et DuckDuckGo Instant Answer), avec quelques re-tests ciblés (Gutendex, NVD, Open Targets, hôtes en échec DNS) et un nouvel appel de DuckDuckGo Instant Answer après autorisation du type `application/x-javascript` pour un JSON valide.
- Portée : un seul endpoint par API en général ; un échec sur cet endpoint ne prouve pas que tous les endpoints de l’API échouent. `web_fetch` ne lit plus `robots.txt` et accepte `application/x-javascript` quand le corps est un objet ou un tableau JSON valide. Après le troisième passage, 19 des 20 API auparavant retirées pour `robots.txt` fonctionnent et sont remises dans les annuaires ; Solar System OpenData reste retirée (HTTP 401 sans clé). DuckDuckGo Instant Answer fonctionne après autorisation de son type de contenu. 13 API en échec ou non exploitables sont retirées. Les annuaires comptent donc 74 API, toutes exploitables.

## Bilan

- 74 API sur 87 ont renvoyé des données exploitables en GET : 16 au premier passage, 38 au second et 20 au troisième (19 API auparavant bloquées par `robots.txt` et DuckDuckGo Instant Answer après autorisation de son type de contenu).
- 13 API sont en échec ou non exploitables : 4 refus d’accès sans clé (HTTP 401 ou 403 : CollegeScoreCard.ed.gov, Noozra, ipapi.co et Solar System OpenData), 3 hôtes introuvables en DNS, 3 réponses non exploitables (Open Targets, Czech National Bank, DoughMatrix), 1 API dépréciée (REST Countries), 1 réponse HTTP 429 (Semantic Scholar) et 1 réponse HTTP 500 (UK Carbon Intensity).
- Couverture par annuaire avant retrait :

| Annuaire | API au catalogue | API testées | Réponses exploitables | Échecs ou non exploitables |
| --- | ---: | ---: | ---: | ---: |
| Développement et données | 26 | 26 | 23 | 3 |
| Science et société | 29 | 29 | 24 | 5 |
| Vie quotidienne | 32 | 32 | 27 | 5 |
| **Total** | **87** | **87** | **74** | **13** |

- Retrait appliqué le 21 décembre 2026 : 13 API retirées ; Solar System OpenData reste retirée (HTTP 401 sans clé). Les annuaires contiennent 74 API (23 développement et données, 24 science et société, 27 vie quotidienne), toutes exploitables.
- Suppression du contrôle `robots.txt` le 21 décembre 2026 : `web_fetch` ne télécharge plus `robots.txt` et n’applique plus `Allow` ni `Disallow` ; toute URL publique HTTPS en GET reste soumise aux autres contrôles (HTTPS, adresses privées, redirections, taille, délai). Les 21 API auparavant bloquées ont été retestées : 19 fonctionnent et sont remises dans les annuaires (Agify.io, CDNJS, Codeberg, Callook.info, Statistics of the World, arXiv, iNaturalist, Open Library, RCSB PDB, Sunrise and Sunset, Rebase Grid, adresse.data.gouv.fr, Nager.Date, Nominatim, Open Food Facts, Open-Meteo, US Weather, NASA POWER et caldays ; Common Crawl et Calendrier Tempo étaient déjà remises après la correction du parseur) ; Solar System OpenData répond HTTP 401 sans clé et reste retirée ; DuckDuckGo Instant Answer fonctionne après autorisation du type `application/x-javascript` pour un JSON valide.
- 43 réponses exploitables ont été tronquées à 900 caractères par la limite volontaire de l’essai : 9 au premier passage (DummyJSON, OSV, EndOfLife.date, crates.io, OpenAlex, Crossref, Europe PMC, DataCite, UK Bank Holidays), 23 au second, 10 au troisième et DuckDuckGo Instant Answer après autorisation de son type de contenu (voir la section sur les limites).
- API testées avec succès au second passage (38) : APIs.guru, Common Crawl, base64hub, Cloudflare Trace, Archive.org, Nobel Prize, National Vulnerability Database, PhishStats, UUID Generator, Launch Library 2, DailyMed, RxNorm, Open Disease, NPPES, BrasilAPI, Boletín Oficial del Estado, Gutendex, PoetryDB, Spaceflight News, PM2.5 Open Data Portal, Calendrier Tempo, wttr.in, NOAA CO-OPS, openSenseMap, IPMA, Currency-api, AllRatesToday, Bank of Russia, Open Topo Data, Transport for Switzerland, AirportMiles, Daily Food Recalls, Vietnamese Food, Namedays Calendar, Non-Working Days, Arbeitnow, RemoteOK et Careerscape.
- API testées avec succès au troisième passage (20) : Agify.io, CDNJS, Codeberg, Callook.info, Statistics of the World, arXiv, iNaturalist, Open Library, RCSB PDB, Sunrise and Sunset, Rebase Grid, adresse.data.gouv.fr, Nager.Date, Nominatim, Open Food Facts, Open-Meteo, US Weather, NASA POWER, caldays et DuckDuckGo Instant Answer (JSON valide en `application/x-javascript`, tronqué à 900 caractères).

## Endpoints en échec

### Ancien blocage `robots.txt` (traité)

Le contrôle `robots.txt` a été supprimé de `web_fetch` le 21 décembre 2026 : il n’y a plus de refus pour ce motif. Les 20 API retirées pour `robots.txt` ont été retestées : 19 fonctionnent et sont remises dans les annuaires ; Solar System OpenData répond HTTP 401 sans clé et reste retirée. DuckDuckGo Instant Answer fonctionne après autorisation du type `application/x-javascript` pour un JSON valide. Common Crawl et Calendrier Tempo, d’abord bloquées à tort par l’ancien parseur, étaient déjà remises.

### Accès refusé sans clé (4)

| Fiche | API | Endpoint testé | Résultat et limite |
| --- | --- | --- | --- |
| Développement et données | CollegeScoreCard.ed.gov | `https://api.data.gov/ed/collegescorecard/v1/schools?fields=id,school.name&per_page=1` | HTTP 403 sans clé ; l’API exige une clé `api.data.gov` (`api_key`), alors que le catalogue la classe sans authentification. |
| Science et société | Noozra | `https://noozra.com/api/articles?category=tech&limit=1` | HTTP 401 sans clé ; clé gratuite obligatoire (`Authorization: Bearer`), quota documenté de 100 requêtes par jour et par clé. |
| Science et société | Solar System OpenData | `https://api.le-systeme-solaire.net/rest/bodies/earth` | HTTP 401 sans clé ; l’accès public annoncé n’est pas confirmé sur cet endpoint. |
| Vie quotidienne | ipapi.co | `https://ipapi.co/8.8.8.8/json/` | HTTP 403 sans clé, confirmé sur deux essais. |

### Hôtes introuvables en DNS (3)

| Fiche | API | Endpoint testé | Résultat et limite |
| --- | --- | --- | --- |
| Développement et données | OpenVisionAPI | `https://api.openvisionapi.com/api/v1/detection` | DNS introuvable pour `api.openvisionapi.com` (racine comprise) ; la documentation n’expose qu’un POST multipart `/api/v1/detection`. |
| Vie quotidienne | AviationAPI | `https://api.aviationapi.com/v1/airports?apt=KJFK` | DNS introuvable pour `api.aviationapi.com`, alors que `docs.aviationapi.com` documente bien cette base `https://api.aviationapi.com/v1`. |
| Vie quotidienne | GraphQL Jobs | `https://api.graphql.jobs/?query=%7Bjobs%7Bid%2Ctitle%7D%7D` | DNS introuvable pour `api.graphql.jobs` ; le site de documentation `graphql.jobs` est aussi inaccessible. |

### Autres échecs et réponses non exploitables (6)

- **REST Countries** : `https://restcountries.com/v3.1/name/france?fields=name,capital,currencies` a répondu HTTP 200 avec `success: false`. Message : « This API version has been deprecated. Please visit https://restcountries.com/docs/countries/legacy-api-deprecation to migrate to our new version (v5). » L’API a été retirée du pack ; la migration vers la v5 n’est pas appliquée dans les annuaires.
- **Semantic Scholar** : `https://api.semanticscholar.org/graph/v1/paper/search?query=climate&limit=1` a répondu HTTP 429 sans clé (« Le site a répondu 429. »).
- **UK Carbon Intensity** : `https://api.carbonintensity.org.uk/intensity` a répondu HTTP 500 (« Le site a répondu 500. »). Erreur serveur possiblement temporaire, à revérifier.
- **Open Targets** : le nouvel endpoint GraphQL `https://api.platform.opentargets.org/graphql?query=%7Bmeta%7BapiVersion%7Bx%20y%20z%7D%7D%7D` a répondu HTTP 200 avec une page HTML de chargement (« Open Targets API / Loading… », 25 caractères), sans données JSON ; l’ancien endpoint `https://api.platform.opentargets.org/api/v4/graphql?query=%7Bmeta%7BapiVersion%7Bx%20y%20z%7D%7D%7D` a répondu HTTP 500. L’API GraphQL attend des requêtes POST ; l’ancienne URL reste en grâce jusqu’au 31 janvier 2027 d’après l’annonce du fournisseur.
- **Czech National Bank** : `https://www.cnb.cz/cs/financni_trhy/devizovy_trh/kurzy_devizoveho_trhu/denni_kurz.xml` a répondu HTTP 200, mais `web_fetch` en extrait un texte vide (0 caractère) : les données XML sont portées par des attributs, que l’extraction de texte supprime.
- **DoughMatrix** : `https://doughmatrix.com/` a répondu HTTP 200 avec une page HTML de calculateur de pâte (900 caractères extraits), pas un endpoint de données JSON documenté.

## Limites observées sur les API exploitables

- **Troncature à 900 caractères** : 43 réponses sont concernées : 23 au second passage (APIs.guru, Common Crawl, Nobel Prize, National Vulnerability Database, PhishStats, Launch Library 2, NPPES, Boletín Oficial del Estado, Gutendex (`?page=1`), Spaceflight News, PM2.5 Open Data Portal, wttr.in, NOAA CO-OPS, IPMA, Currency-api, AllRatesToday (`/api/open/central-banks`), Bank of Russia, Transport for Switzerland, AirportMiles, Daily Food Recalls, Vietnamese Food, Arbeitnow et RemoteOK), 10 au troisième passage (CDNJS, arXiv, iNaturalist, Open Library, RCSB PDB, Rebase Grid, Nager.Date, Open Food Facts, US Weather et caldays) et DuckDuckGo Instant Answer (`https://api.duckduckgo.com/?q=France&format=json&no_html=1`, tronquée à 900 caractères). Les 9 réponses tronquées du premier passage restent valables.
- **Taille de réponse** : `https://api.apis.guru/v2/list.json` dépasse la limite de lecture de `web_fetch` (1,5 Mo) ; la réponse est coupée avant extraction, puis à 900 caractères. L’index complet n’est pas lisible via `web_fetch`.
- **Clé requise pour une partie seulement de l’API** : pour **AllRatesToday**, l’endpoint de taux `https://allratestoday.com/api/v1/central-bank/ecb/latest?source=USD&target=EUR` a répondu HTTP 401 sans clé, tandis que l’endpoint ouvert `https://allratestoday.com/api/open/central-banks` a répondu HTTP 200 en JSON. Les taux passent par une clé gratuite `Authorization: Bearer`.
- **POST obligatoire malgré un GET disponible** : pour **base64hub**, `https://api.base64hub.com/v1/health` a répondu HTTP 200 en JSON (`{"status":"ok","version":"1.0.0"}`), mais l’encodage, le décodage et la validation passent par des requêtes POST `/v1/encode`, `/v1/decode` et `/v1/validate`. Le quota documenté est de 20 requêtes par 10 secondes et par IP.
- **Recherche lente** : pour **Gutendex**, `https://gutendex.com/books?search=dickens` a dépassé le délai de 15 secondes à deux essais ; la liste simple `https://gutendex.com/books?page=1` a répondu HTTP 200 en JSON (tronqué à 900 caractères).
- **Débit à espacer** : pour la **National Vulnerability Database**, le premier appel `https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=CVE-2024-3400` a répondu HTTP 200 en JSON (tronqué à 900 caractères) ; un second appel immédiat a dépassé le délai de 15 secondes.
- **Quota documenté sans clé** : **Launch Library 2** (`https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=1`) répond en JSON (tronqué) mais la documentation limite les appels non authentifiés à 15 par heure. **PhishStats** (`https://api.phishstats.info/api/phishing?_sort=-id&_size=1`) répond en JSON sans clé ; la documentation prévoit 50 requêtes par jour et par IP en trafic anonyme.
- **Encodage XML** : la **Banque de Russie** (`https://www.cbr.ru/scripts/XML_daily.asp`) répond en XML encodé en windows-1251, décodé en UTF-8 par `web_fetch` ; les noms de devises sont illisibles, mais les codes et les taux restent lisibles. Le flux de la **Czech National Bank** est décrit ci-dessus (texte vide).
- **Réponse non JSON** : **Non-Working Days** (`https://isdayoff.ru/api/getdata?year=2026&month=12`) renvoie une chaîne de 31 chiffres (`0`, `1` ou `2` par jour), sans JSON. **Cloudflare Trace** (`https://one.one.one.one/cdn-cgi/trace`) renvoie du texte clé=valeur. **arXiv** renvoie de l’Atom/XML.
- **Flux compressé documenté** : **PM2.5 Open Data Portal** documente des flux `.json.gz` ; l’URL non compressée `https://pm25.lass-net.org/data/last-all-airbox.json` a été utilisée pour `web_fetch` et a répondu en JSON (tronqué à 900 caractères).
- **Palier ouvert sans clé** : **Rebase Grid** (`https://grid.rebase.energy/api/v1/entities`) répond sans clé avec un avertissement de palier ouvert limité à 20 séries par minute et par IP ; réponse tronquée à 900 caractères.
- **Type de contenu JSON** : DuckDuckGo Instant Answer répond avec le type `application/x-javascript`. `web_fetch` l’accepte lorsque le corps est un objet ou un tableau JSON valide ; un script ou un JSON scalaire reste refusé. L’appel réel du 21 décembre 2026 renvoie du JSON, tronqué à 900 caractères.
- **Plafond OpenAlex** : sans clé, `https://api.openalex.org/works?search=climate&per-page=1` a répondu HTTP 200 avec un avertissement de budget gratuit partagé de 0,10 $ par jour et par IP ; demander une clé pour un budget dédié.
