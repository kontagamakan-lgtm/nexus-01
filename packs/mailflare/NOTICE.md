# Notice du pack Mailflare adapté

## Source

- Projet : Mailflare
- Dépôt source : https://github.com/coworkinc/mailflare
- Commit analysé : `6bd59fee315775aa9ff8c59474d6c45e390f45d8` (version 0.6.5)
- Licence source : GNU Affero General Public License v3.0 (AGPL-3.0)
- Fichier de licence : `LICENSE`, copié du dépôt source
- Adaptation : textes français originaux pour NEXUS-01, sans copie de code

Le fichier `LICENSE` du dépôt source est la licence AGPL-3.0 générique de la
Free Software Foundation. Aucune mention de copyright propre au projet n’y est
inscrite ; la provenance reprend donc le dépôt, le commit, la version et la
licence sans inventer de titulaire.

## Concepts retenus

Rédaction et envoi préparé, destinataires, pièces jointes, annulation et
programmation, rappels de relance, report, notes de conversation, dossiers,
étiquettes, règles non destructives, recherche par opérateurs, détection des
envois de masse, promotions et abonnements, hameçonnage, liens et pièces
dangereuses, score anti-spam et réputation, SPF, DKIM, DMARC, rapports,
MTA-STS, TLS-RPT, rebonds et liste de suppression, calendrier, fuseaux,
récurrence, réservation, Drive, partage, rétention, passkeys, second facteur,
SSO, mots de passe d’application, clés API et MCP, chiffrement, assistant de
messagerie, brouillons relus, approbations humaines, fichiers convertis,
envois en masse, serveurs MCP externes, sauvegardes, restauration, import
Google Takeout, export `.mbox`, comptes, boîtes partagées, journal d’audit,
gouvernance des changements et modularité des applications.

## Éléments retirés

Hébergement Cloudflare Workers, Vercel, Docker et serveur Node ; interface
Next.js ; routes web, API, JMAP, CalDAV, CardDAV, MCP et webhooks publics ;
bases D1, PostgreSQL, MySQL, SQLite, Neon, Turso, PGlite et PlanetScale ;
stockage R2, B2, S3 et Vercel Blob ; files, tâches planifiées et migrations ;
fournisseurs SMTP, IMAP, Resend, Amazon SES et Cloudflare Email ; gestion
DNS, domaines, boîtes et alias ; envoi réel, programmation, réponse
automatique, accusés de lecture, tri en arrière-plan, notifications push et
calendrier ; comptes, authentification, passkeys, SSO, mots de passe, clés
API et MCP, chiffrement serveur et récupération ; réservations publiques,
appels vidéo, Drive, téléversements, partages et liens publics ; assistant
IA, fournisseurs de modèles, serveurs MCP, plugins exécutables, mises à jour
automatiques, paiements, licences commerciales et télémétrie.

## Frontière avec l’auto-évolution

La source `mailflare` est distincte de l’auto-évolution. Le pack n’ajoute
aucun outil, aucun onglet, aucun scénario par défaut et aucun droit
supplémentaire. Les règles de sécurité, les confirmations, le HITL, le
périmètre autorisé et le chiffrement local restent inchangés. Les méthodes ne
se connectent à aucun service et n’envoient, ne modifient, ne suppriment ni
ne partagent aucune donnée réelle.

## Audit

La synchronisation automatique au démarrage et l’import manuel écrivent `mailflare_import`. Un manifeste invalide ou une
empreinte altérée écrit `mailflare_import_blocked` et refuse l’import, sauf
réimport explicite avec `allowRepin`. Voir `provenance.md`.
