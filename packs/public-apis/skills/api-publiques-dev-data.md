---
name: api-publiques-dev-data
title: API publiques : développement et données
description: Annuaire distillé d’API sans clé et en HTTPS pour le développement, les données ouvertes, la sécurité et les jeux de test.
---
# API publiques : développement et données

Catalogue distillé depuis le dépôt public-apis (snapshot du 21 décembre 2026).
Toutes les lignes ont été filtrées sur Auth=Non et HTTPS=Oui dans la source. La colonne CORS et les remarques sont indicatives : vérifier la documentation avant usage. La licence MIT du catalogue ne couvre pas les données servies par chaque API. Les API en échec ou non exploitables au test réel `web_fetch` du 21/12/2026 ont été retirées de cet annuaire. Depuis le 21/12/2026, `web_fetch` ne consulte plus `robots.txt` et accepte `application/x-javascript` quand le corps est un objet ou un tableau JSON valide ; les API auparavant bloquées uniquement pour ces motifs ont été retestées et remises si elles fonctionnent (Common Crawl, CDNJS, Codeberg, Agify.io, Callook.info, Statistics of the World, DuckDuckGo Instant Answer). La note `verification-2026-12-21.md` liste les retraits et les limites des API conservées. Les appels réels passent par `web_fetch` en GET uniquement, sans en-tête personnalisé et sans secret ; voir la compétence `consommer-api-publique`.

## Développement et outils

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| APIs.guru | [apis.guru](https://apis.guru/api-doc/) | Spécifications OpenAPI et Swagger d’API publiques. | Non | Oui | Inconnu | Index communautaire ; vérifier la fraîcheur de la spécification. Test `web_fetch` du 21/12/2026 : l’index `list.json` dépasse 1,5 Mo et n’est pas lisible en entier ; réponse tronquée à 900 caractères. |
| CDNJS | [api.cdnjs.com](https://api.cdnjs.com/libraries/jquery) | Métadonnées des bibliothèques JavaScript hébergées par CDNJS. | Non | Oui | Inconnu | Remplacer `jquery` par le nom du paquet dans le chemin. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères. |
| crates.io | [crates.io](https://crates.io/data-access) | Versions, téléchargements et dépendances des crates Rust. | Non | Oui | Oui | API officielle Rust ; un User-Agent descriptif est demandé. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| Codeberg | [codeberg.org](https://codeberg.org/api/swagger) | Dépôts, tickets et utilisateurs de la forge Codeberg. | Non | Oui | Oui | API compatible Gitea ; aucun clone de dépôt ici. Test `web_fetch` du 21/12/2026 : réponse JSON courte (45 caractères). |
| EndOfLife.date | [endoflife.date](https://endoflife.date/docs/api) | Dates de fin de support des logiciels et langages. | Non | Oui | Oui | Données maintenues par la communauté ; citer la date de consultation. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| DuckDuckGo Instant Answer | [DuckDuckGo](https://api.duckduckgo.com/) | Réponses instantanées, résumés et définitions. | Non | Oui | Oui | Ne remplace pas une recherche web complète. Test `web_fetch` du 21/12/2026 : type de contenu `application/x-javascript` accepté car la réponse est un JSON valide ; réponse tronquée à 900 caractères. |
| Common Crawl | [Common Crawl](https://index.commoncrawl.org/) | Interroger l’index des archives web de Common Crawl. | Non | Oui | Oui | Index volumineux ; réponses parfois lentes et bornées. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères. |
| base64hub | [base64hub](https://base64hub.com/docs/api/) | Encoder, décoder et valider du Base64. | Non | Oui | Oui | Ne jamais placer de secret dans l’URL ou la charge utile. Test `web_fetch` du 21/12/2026 : `/v1/health` répond en JSON, mais l’encodage, le décodage et la validation exigent un POST (quota 20 requêtes par 10 s et par IP). |
| Agify.io | [Agify.io](https://agify.io) | Estimer l’âge associé à un prénom. | Non | Oui | Oui | Estimation statistique ; ne pas en faire une donnée personnelle fiable. Test `web_fetch` du 21/12/2026 : réponse JSON courte (39 caractères). |
| Cloudflare Trace | [cloudflare-trace-api](https://github.com/fawazahmed0/cloudflare-trace-api) | Afficher l’IP, le pays, l’horodatage et la version HTTP/TLS vus par Cloudflare. | Non | Oui | Oui | Miroir documenté d’un point de terminaison Cloudflare. Test `web_fetch` du 21/12/2026 : texte clé=valeur, pas du JSON. |

## Données ouvertes

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Archive.org | [archive.readme.io](https://archive.readme.io/docs) | Métadonnées et contenus de l’Internet Archive. | Non | Oui | Non | CORS absent pour le navigateur, sans effet pour `web_fetch`. |
| Nobel Prize | [Nobel Prize](https://www.nobelprize.org/about/developer-zone-2/) | Lauréats, prix et événements Nobel. | Non | Oui | Oui | Citer la fondation Nobel et vérifier les conditions d’attribution. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| Callook.info | [Callook.info](https://callook.info) | Indicatifs et informations des radioamateurs américains. | Non | Oui | Inconnu | Données de test ou de démonstration ; couverture américaine. Test `web_fetch` du 21/12/2026 : réponse JSON courte (631 caractères). |
| Statistics of the World | [Statistics of the World](https://statisticsoftheworld.com/api-docs) | Indicateurs économiques de 218 pays : PIB, population, inflation. | Non | Oui | Oui | Source secondaire ; citer l’organisme d’origine. Test `web_fetch` du 21/12/2026 : réponse JSON courte (252 caractères). |
| World Bank | [Banque mondiale](https://datahelpdesk.worldbank.org/knowledgebase/topics/125589) | Indicateurs de développement de la Banque mondiale. | Non | Oui | Non | CORS absent, sans effet pour `web_fetch` ; réponses XML ou JSON. |

## Sécurité

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| OSV | [OSV](https://google.github.io/osv.dev/api/) | Vulnérabilités des paquets open source. | Non | Oui | Oui | Interroger par écosystème et nom de paquet. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| EPSS | [FIRST EPSS](https://api.first.org/epss/) | Probabilité quotidienne d’exploitation des CVE. | Non | Oui | Oui | Complète le score CVSS sans le remplacer. |
| Shodan InternetDB | [InternetDB](https://internetdb.shodan.io/docs) | Ports ouverts, noms d’hôte et vulnérabilités connues d’une IP. | Non | Oui | Oui | Données publiques agrégées ; ne constitue pas un scan en direct. |
| National Vulnerability Database | [NVD](https://nvd.nist.gov/vuln/Data-Feeds/JSON-feed-changelog) | Flux JSON officiel des CVE de la NVD. | Non | Oui | Inconnu | Flux volumineux ; préférer une requête ciblée par CVE. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères ; un second appel immédiat a dépassé le délai de 15 secondes. |
| PhishStats | [PhishStats](https://phishstats.info/) | Base d’URL et d’adresses signalées comme hameçonnage. | Non | Oui | Inconnu | Vérifier la fraîcheur ; ne jamais ouvrir les liens trouvés. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères ; quota documenté de 50 requêtes par jour et par IP en trafic anonyme. |

## Jeux de test et prototypage

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| JSONPlaceholder | [JSONPlaceholder](https://jsonplaceholder.typicode.com) | Fausses ressources REST pour prototyper : articles, utilisateurs, commentaires. | Non | Oui | Oui | Service de démonstration ; données fictives. |
| DummyJSON | [DummyJSON](https://dummyjson.com/) | Fausses données REST : produits, utilisateurs, paniers et commentaires. | Non | Oui | Oui | Données fictives ; ne pas les présenter comme réelles. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| UUID Generator | [uuidtools.com](https://www.uuidtools.com/docs) | Générer des UUID v1, v3, v4 ou v5. | Non | Oui | Non | CORS absent ; générer localement quand l’outil existe. |
