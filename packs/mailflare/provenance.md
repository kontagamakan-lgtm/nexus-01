# Provenance du pack Mailflare

- Dépôt source : https://github.com/coworkinc/mailflare
- Commit analysé : `6bd59fee315775aa9ff8c59474d6c45e390f45d8`
- Date du commit source : 21 décembre 2026
- Version source : 0.6.5
- Licence : GNU Affero General Public License v3.0 (AGPL-3.0)
- Fichier de licence copié : `LICENSE`
- Adaptation : textes français originaux pour NEXUS-01, Markdown seul.

## Éléments repris comme concepts

Organisation et communication par courriel : brouillon, destinataires,
pièces, délais, modèles et signature, relances et suivi, dossiers,
étiquettes, règles et recherche, promotions et abonnements, hameçonnage,
pièces dangereuses, anti-spam et réputation, délivrabilité, DMARC, MTA-STS,
TLS-RPT, rebonds et suppression, calendrier et réservation, fichiers et
partage, comptes et secrets, assistant IA et MCP avec validation humaine,
sauvegardes, import et export, gouvernance d’équipe.

## Éléments retirés

Toute l’infrastructure et les services de Mailflare : hébergement et
conteneurs, interface web, routes API, protocoles de messagerie et d’accès,
bases de données, stockage objet, files et tâches planifiées, fournisseurs
d’envoi et de réception, DNS et domaines, envoi réel et automatisations,
comptes et authentification, clés et secrets serveur, calendrier,
réservations, appels, Drive, assistant IA, MCP, plugins, mises à jour,
paiements, télémétrie, scripts et dépendances exécutables.

## Mise à jour

Aucune mise à jour automatique n’existe. Pour mettre à jour le pack, un humain
remplace les fichiers Markdown, régénère `manifest.json`, vérifie le diff, puis
réimporte avec l’option `allowRepin`. Une empreinte différente sans `allowRepin`
refuse l’import et écrit un événement d’audit `mailflare_import_blocked`.

## Limites

Le pack ne contient ni outil de sous-agent, ni serveur, ni client de
messagerie, ni minuteur, ni hook, ni script exécutable, ni appel réseau. Il ne
remplace pas une messagerie : il aide à préparer, trier, sécuriser et
gouverner des échanges à partir de contenus fournis ou déclarés, sans envoyer
ni modifier de données réelles.
