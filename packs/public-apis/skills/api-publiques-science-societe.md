---
name: api-publiques-science-societe
title: API publiques : science et société
description: Annuaire distillé d’API sans clé et en HTTPS pour les sciences, la santé, les données publiques, les livres, la presse et l’environnement.
---
# API publiques : science et société

Catalogue distillé depuis le dépôt public-apis (snapshot du 21 décembre 2026).
Toutes les lignes ont été filtrées sur Auth=Non et HTTPS=Oui dans la source. La colonne CORS et les remarques sont indicatives : vérifier la documentation avant usage. Les données de santé, les référentiels publics et les contenus de presse gardent leurs propres licences et conditions ; la licence MIT du catalogue ne s’y applique pas. Les API en échec ou non exploitables au test réel `web_fetch` du 21/12/2026 ont été retirées de cet annuaire. Depuis le 21/12/2026, `web_fetch` ne consulte plus `robots.txt` ; les API auparavant bloquées uniquement pour ce motif ont été retestées et remises si elles fonctionnent (Calendrier Tempo, arXiv, iNaturalist, Open Library, RCSB PDB, Sunrise and Sunset, Rebase Grid). Solar System OpenData reste retirée : HTTP 401 sans clé lors du retest. La note `verification-2026-12-21.md` liste les retraits et les limites des API conservées. Les appels réels passent par `web_fetch` en GET uniquement, sans en-tête personnalisé et sans secret ; voir la compétence `consommer-api-publique`.

## Sciences et recherche

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| arXiv | [arXiv](https://info.arxiv.org/help/api/user-manual.html) | Prépublications en physique, mathématiques, informatique et domaines liés. | Non | Oui | Inconnu | API Atom ou XML ; limiter la cadence des requêtes. Test `web_fetch` du 21/12/2026 : réponse XML tronquée à 900 caractères. |
| OpenAlex | [OpenAlex](https://docs.openalex.org/) | Catalogue ouvert des travaux, auteurs, institutions et revues. | Non | Oui | Oui | Ajouter un paramètre `mailto` pour le bon usage de l’API. Test `web_fetch` du 21/12/2026 : sans clé, budget gratuit de 0,10 $ par jour et par IP partagée (avertissement dans la réponse) ; demander une clé pour un budget dédié ; réponse tronquée à 900 caractères. |
| DataCite | [DataCite](https://support.datacite.org/docs/rest-api) | Métadonnées des DOI : jeux de données, articles et logiciels. | Non | Oui | Oui | API REST JSON ; filtres par préfixe ou identifiant. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| Europe PMC | [Europe PMC](https://europepmc.org/RestfulWebService) | Littérature biomédicale et résumés en accès ouvert. | Non | Oui | Oui | API REST JSON ou XML ; citer PMID ou DOI. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| Crossref Metadata Search | [Crossref](https://github.com/CrossRef/rest-api-doc) | Métadonnées bibliographiques d’articles, livres et chapitres. | Non | Oui | Inconnu | Utile pour les DOI, auteurs et citations. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| GBIF | [GBIF](https://www.gbif.org/developer/summary) | Occurrences et taxonomie de la biodiversité mondiale. | Non | Oui | Oui | Citer GBIF et le jeu de données d’origine. |
| iNaturalist | [iNaturalist](https://api.inaturalist.org/v1/docs/) | Observations naturalistes et fiches d’espèces. | Non | Oui | Oui | API v1 ; respecter les limites de débit. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères. |
| RCSB PDB | [RCSB PDB](https://data.rcsb.org/) | Structures 3D de protéines et d’acides nucléiques. | Non | Oui | Oui | API de données uniquement ; pas de rendu 3D. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères. |
| Launch Library 2 | [The Space Devs](https://thespacedevs.com/llapi) | Lancements spatiaux passés et à venir. | Non | Oui | Oui | Vérifier la version et les limites de l’offre gratuite. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères ; documentation limitée à 15 appels non authentifiés par heure. |
| Sunrise and Sunset | [Sunrise-Sunset](https://sunrise-sunset.org/api) | Heures de lever et coucher du soleil par coordonnées. | Non | Oui | Non | CORS absent, sans effet pour `web_fetch`. Test `web_fetch` du 21/12/2026 : réponse JSON courte (366 caractères). |

## Santé

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| DailyMed | [DailyMed](https://dailymed.nlm.nih.gov/dailymed/app-support-web-services.cfm) | Étiquettes et notices de médicaments de la FDA américaine. | Non | Oui | Inconnu | Référentiel américain ; ne remplace pas un avis médical. |
| RxNorm | [RxNorm](https://lhncbc.nlm.nih.gov/RxNav/APIs/RxNormAPIs.html) | Noms normalisés de médicaments, codes RxCUI et NDC. | Non | Oui | Oui | Référentiel américain ; vérifier la version. |
| Open Disease | [disease.sh](https://disease.sh/) | Statistiques agrégées COVID-19 et grippe. | Non | Oui | Oui | Données agrégées ou historiques ; pas un avis médical. |
| NPPES | [NPPES](https://npiregistry.cms.hhs.gov/registry/help-api) | Annuaire des prestataires de santé enregistrés aux États-Unis. | Non | Oui | Inconnu | Données publiques américaines ; ne pas réutiliser comme annuaire commercial. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |

## Gouvernement et citoyenneté

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| BrasilAPI | [BrasilAPI](https://brasilapi.com.br/) | Données publiques brésiliennes : entreprises, banques, géographie, domaines. | Non | Oui | Oui | Agrégateur communautaire de sources officielles. |
| Boletín Oficial del Estado | [BOE](https://www.boe.es/datosabiertos/) | Données ouvertes du journal officiel espagnol : lois et résumés. | Non | Oui | Inconnu | Formats XML ou JSON ; documentation en espagnol. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |
| UK Bank Holidays | [GOV.UK](https://www.gov.uk/bank-holidays.json) | Jours fériés bancaires d’Angleterre, d’Écosse, du pays de Galles et d’Irlande du Nord. | Non | Oui | Inconnu | Fichier JSON statique mis à jour officiellement. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |

## Livres et presse

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Open Library | [Open Library](https://openlibrary.org/developers/api) | Livres, éditions, couvertures et auteurs. | Non | Oui | Non | CORS absent, sans effet pour `web_fetch`. Test `web_fetch` du 21/12/2026 : réponse JSON tronquée à 900 caractères. |
| Gutendex | [Gutendex](https://gutendex.com/) | Catalogue JSON des livres du Projet Gutenberg. | Non | Oui | Inconnu | Respecter le domaine public et les conditions du Projet Gutenberg. Test `web_fetch` du 21/12/2026 : la recherche `?search=dickens` a dépassé 15 secondes à deux essais ; `?page=1` répond en JSON, tronqué à 900 caractères. |
| PoetryDB | [PoetryDB](https://github.com/thundercomb/poetrydb#readme) | Poèmes et poètes du domaine public. | Non | Oui | Oui | API de lecture simple ; vérifier les droits sur les traductions. |
| Spaceflight News | [Spaceflight News](https://spaceflightnewsapi.net) | Articles d’actualité spatiale agrégés. | Non | Oui | Oui | Citer les sources d’origine de chaque article. Test `web_fetch` du 21/12/2026 : réponse tronquée à 900 caractères. |

## Environnement et énergie

| API | Documentation | Description | Auth | HTTPS | CORS | Remarques |
| --- | --- | --- | --- | --- | --- | --- |
| Rebase Grid | [Rebase Grid](https://grid.rebase.energy/docs/v1) | Prix de l’électricité, charge, production et flux transfrontaliers en Europe. | Non | Oui | Oui | Agrégateur ; citer les sources d’origine. Test `web_fetch` du 21/12/2026 : palier ouvert sans clé, 20 séries par minute et par IP ; réponse tronquée à 900 caractères. |
| PM2.5 Open Data Portal | [LASS PM2.5](https://pm25.lass-net.org/#apis) | Mesures de capteurs citoyens de particules PM2.5. | Non | Oui | Inconnu | Données non calibrées ; usage indicatif uniquement. Flux documentés en `.json.gz` ; test `web_fetch` du 21/12/2026 : l’URL non compressée `last-all-airbox.json` répond en JSON, tronquée à 900 caractères. |
| Calendrier Tempo | [Calendrier Tempo](https://www.calendrier-tempo.fr/api-tempo) | Couleurs et tarifs du jour et du lendemain du tarif EDF Tempo. | Non | Oui | Oui | Service indépendant lié à EDF Tempo ; vérifier les conditions. Test `web_fetch` du 21/12/2026 : réponse JSON courte (331 caractères). |
