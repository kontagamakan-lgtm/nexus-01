---
name: api-publiques-quotidien
title: API publiques : vie quotidienne
description: Annuaire distillé d’API sans clé et en HTTPS pour la météo, le change, le géocodage, les transports, l’alimentation, le calendrier et l’emploi.
---
# API publiques : vie quotidienne

Catalogue distillé depuis le dépôt public-apis (snapshot du 21 décembre 2026).
Toutes les lignes ont été filtrées sur Auth=Non et HTTPS=Oui dans la source. La colonne CORS et les remarques sont indicatives : vérifier la documentation, les quotas et les conditions d’utilisation avant usage. Pour le change et les données personnelles, croiser avec une source officielle et ne pas envoyer de données identifiantes dans l’URL. Les API en échec ou non exploitables au test réel `web_fetch` du 21/12/2026 ont été retirées de cet annuaire. Depuis le 21/12/2026, `web_fetch` ne consulte plus `robots.txt` ; les API auparavant bloquées uniquement pour ce motif ont été retestées et remises si elles fonctionnent (Open-Meteo, US Weather, NASA POWER, Nominatim, adresse.data.gouv.fr, Open Food Facts, Nager.Date, caldays). La note `verification-2026-12-21.md` liste les retraits et les limites des API conservées. Les appels réels passent par `web_fetch` en GET uniquement, sans en-tête personnalisé et sans secret ; voir la compétence `consommer-api-publique`.

## Météo

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Open-Meteo | [Open-Meteo](https://open-meteo.com/) | Prévisions météo mondiales heure par heure et jusqu’à seize jours. | Non | Oui | Oui | Gratuit pour usage non commercial ; attribuer Open-Meteo et vérifier les quotas. Test `web_fetch` du 21/12/2026 : réponse JSON courte (322 caractères). |
| wttr.in | [wttr.in](https://wttr.in/:help) | Météo en texte, JSON ou image pour une ville ou des coordonnées. | Non | Oui | Oui | Service best-effort ; ne pas surcharger. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| US Weather | [weather.gov](https://www.weather.gov/documentation/services-web-api) | Alertes, prévisions et observations météo aux États-Unis. | Non | Oui | Oui | Couverture américaine ; un User-Agent descriptif est demandé. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères. |
| NOAA CO-OPS | [NOAA CO-OPS](https://api.tidesandcurrents.noaa.gov/api/prod/) | Marées, courants et niveaux d’eau aux États-Unis. | Non | Oui | Inconnu | Préciser unités et fuseau horaire dans la requête. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| openSenseMap | [openSenseMap](https://api.opensensemap.org/) | Mesures de stations météo et capteurs environnementaux citoyens. | Non | Oui | Oui | Qualité variable selon les capteurs. |
| NASA POWER | [NASA POWER](https://power.larc.nasa.gov/docs/) | Données solaires et météo pour l’énergie, l’agriculture et le bâtiment. | Non | Oui | Oui | Choisir les paramètres et la communauté dans la requête. Test `web_fetch` du 21/12/2026 : réponse JSON courte (494 caractères). |
| IPMA | [IPMA](https://api.ipma.pt/open-data/) | Prévisions et avertissements météo du Portugal. | Non | Oui | Inconnu | Données en portugais ; couverture limitée au Portugal. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |

## Change

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Frankfurter | [Frankfurter](https://frankfurter.dev) | Taux de change de référence, conversion et séries historiques. | Non | Oui | Oui | Sources BCE et banques centrales ; aucune prévision. |
| Currency-api | [currency-api](https://github.com/fawazahmed0/currency-api#readme) | Taux de change pour plus de 150 devises via CDN. | Non | Oui | Oui | Service communautaire ; croiser avec une source officielle pour la comptabilité. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| AllRatesToday | [AllRatesToday](https://allratestoday.com/central-bank-rates-api/) | Taux de change officiels de banques centrales. | Non | Oui | Oui | Vérifier la date de publication des taux. Test `web_fetch` du 21/12/2026 : l’endpoint ouvert `/api/open/central-banks` répond en JSON, tronqué à 900 caractères ; l’endpoint des taux a répondu HTTP 401 sans clé (clé gratuite `Authorization: Bearer` requise). |
| Bank of Russia | [Banque de Russie](https://www.cbr.ru/development/SXML/) | Taux de change et données financières de la Banque de Russie en XML. | Non | Oui | Inconnu | XML ; documentation en russe. Test `web_fetch` du 21/12/2026 : réponse XML tronquée à 900 caractères, encodée en windows-1251 et décodée en UTF-8 ; les noms de devises sont illisibles, les codes et taux restent lisibles. |

## Géocodage et adresses

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Nominatim | [Nominatim](https://nominatim.org/release-docs/latest/api/Overview/) | Géocodage direct et inverse mondial basé sur OpenStreetMap. | Non | Oui | Oui | Respecter la politique d’usage : requêtes espacées, attribution OpenStreetMap, User-Agent identifiable. Test `web_fetch` du 21/12/2026 : réponse JSON courte (536 caractères). |
| adresse.data.gouv.fr | [Adresse data.gouv.fr](https://adresse.data.gouv.fr) | Recherche d’adresses françaises, géocodage et géocodage inverse. | Non | Oui | Inconnu | Service public français ; API sur geo.api.gouv.fr, quotas raisonnables. Test `web_fetch` du 21/12/2026 : réponse JSON courte (576 caractères). |
| Open Topo Data | [Open Topo Data](https://www.opentopodata.org) | Altitude et profondeur océanique pour des coordonnées. | Non | Oui | Non | CORS absent, sans effet pour `web_fetch` ; choisir le jeu de données. |
| GeoJS | [GeoJS](https://www.geojs.io/) | Géolocalisation d’adresse IP et données réseau. | Non | Oui | Oui | Localisation approximative ; ne pas confondre avec une position GPS. |

## Transports

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Transport for Switzerland | [opendata.ch](https://transport.opendata.ch/) | Horaires et tableaux de départ des transports publics suisses. | Non | Oui | Inconnu | API publique suisse ; vérifier les conditions et la cadence. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| AirportMiles | [AirportMiles](https://airportmiles.com/api) | Codes d’aéroports, distances, routes et trafic passagers en JSON statique. | Non | Oui | Oui | Fichiers statiques ; pas de recherche temps réel. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |

## Alimentation

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Open Food Facts | [Open Food Facts](https://world.openfoodfacts.org/data) | Base ouverte de produits alimentaires : ingrédients, allergènes, nutrition. | Non | Oui | Inconnu | Données collaboratives, qualité variable ; licence ODbL et attribution. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères. |
| Daily Food Recalls | [Daily Food Recalls](https://dailyfoodrecalls.com/api/) | Rappels de produits alimentaires américains FDA et USDA. | Non | Oui | Oui | Agrégateur ; vérifier la source officielle avant diffusion. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| Vietnamese Food | [Vietnamese Food](https://github.com/dangduycuong/vietnamese-food-api) | Plats, boissons et ingrédients vietnamiens. | Non | Oui | Oui | Données communautaires ; couverture à vérifier. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |

## Calendrier

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Nager.Date | [Nager.Date](https://date.nager.at) | Jours fériés publics pour plus de 90 pays. | Non | Oui | Non | CORS absent, sans effet pour `web_fetch` ; préciser pays et année. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères. |
| caldays | [caldays](https://caldays.com/api) | Jours fériés publics pour plus de 195 pays. | Non | Oui | Oui | Service tiers ; vérifier l’année et la couverture. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères. |
| Namedays Calendar | [Namedays](https://nameday.abalin.net) | Fêtes des prénoms dans plusieurs pays. | Non | Oui | Oui | Traditions locales variables ; ne pas généraliser à un pays. |
| Non-Working Days | [isdayoff.ru](https://isdayoff.ru) | Jours ouvrés, chômés ou raccourcis en Russie, dans la CEI et aux États-Unis. | Non | Oui | Oui | Préciser le pays et le type de jour dans les paramètres. Test `web_fetch` du 21/12/2026 : réponse texte de 31 chiffres (`0`, `1` ou `2` par jour), sans JSON. |

## Emploi

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Arbeitnow | [Arbeitnow](https://documenter.getpostman.com/view/18545278/UVJbJdKh) | Offres d’emploi en Europe et à distance. | Non | Oui | Oui | Agrégateur ; citer et ouvrir les offres d’origine. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| RemoteOK | [RemoteOK](https://remoteok.com/api) | Offres d’emploi à distance par métier et technologie. | Non | Oui | Oui | Respecter les conditions du site ; pas d’automatisation massive. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| Careerscape | [Careerscape](https://data.cs-recruiters.com/api/) | Offres d’emploi américaines en JSON, XML, CSV ou RSS. | Non | Oui | Oui | Service tiers ; vérifier la fraîcheur des annonces. |
