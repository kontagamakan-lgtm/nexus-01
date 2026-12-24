# Pack Mailflare adapté

Ce pack reprend des méthodes d’organisation et de communication de Mailflare
(`github.com/coworkinc/mailflare`, version `0.6.5`, commit
`6bd59fee315775aa9ff8c59474d6c45e390f45d8`, projet Mailflare de Cowork.inc,
licence AGPL-3.0) et les adapte en français à NEXUS-01. Aucun code source
n’est copié ni exécuté : les textes sont originaux.

## Contenu

- 14 compétences : méthode, rédaction et envoi préparé, relances et suivi,
  tri et recherche, promotions et désabonnements, hameçonnage et pièces
  jointes, anti-spam et réputation, délivrabilité et domaines, calendrier et
  réservation, fichiers et partage, comptes et secrets, assistant IA et MCP,
  sauvegardes et import, équipe et gouvernance.
- 6 commandes : `/mailflare-message`, `/mailflare-tri`, `/mailflare-securite`,
  `/mailflare-reunion`, `/mailflare-fichiers` et `/mailflare-audit`.

## Rôle

Le pack aide à rédiger un message et vérifier ses destinataires et pièces,
préparer des relances, classer et rechercher des messages, reconnaître les
envois de masse et se désinscrire avec prudence, juger un message suspect ou
une pièce jointe, interpréter le anti-spam, surveiller l’authentification et
les rebonds d’un domaine, préparer un créneau, décider d’un partage et d’une
rétention, protéger les accès, encadrer un assistant et des outils MCP,
vérifier une sauvegarde ou un import, et organiser les accès d’une équipe.
Il travaille uniquement sur des messages, listes, configurations ou fichiers
fournis ou déjà présents dans le dossier autorisé. Aucun outil agent
supplémentaire n’est ajouté.

## Ce qui est retiré de Mailflare

L’hébergement Cloudflare Workers, Vercel, Docker et le serveur Node, les
routes web et API, JMAP, CalDAV, CardDAV, MCP et les webhooks publics sont
retirés. Les bases D1, PostgreSQL, MySQL, SQLite, Neon, Turso, PGlite,
PlanetScale, le stockage R2, B2, S3 et Vercel Blob, les files, les tâches
planifiées, les fournisseurs SMTP, IMAP, Resend, Amazon SES et Cloudflare
Email, la gestion DNS, des domaines et des boîtes, l’envoi réel, les envois
programmés, les réponses automatiques, les accusés de lecture, le tri
arrière-plan, les notifications push, les comptes, l’authentification, les
passkeys, le SSO, les mots de passe, les clés API et MCP, le chiffrement
serveur, le calendrier, les réservations publiques, les appels vidéo, le
Drive, les téléversements et partages, l’assistant IA, les fournisseurs de
modèles, les plugins exécutables, les mises à jour automatiques, les
migrations, les paiements, les licences commerciales et la télémétrie sont
retirés. Le pack est du Markdown seul, sans script, sans asset et sans appel
réseau.

## Import et auto-évolution

Le pack local est synchronisé automatiquement au démarrage de NEXUS-01.
L’import manuel reste disponible dans **Agent → Revue** pour réimporter ou
réparer un élément, audité (`mailflare_import` et `mailflare_import_blocked`),
avec manifeste SHA-256 et épingles, sans jamais écraser une entrée existante.
Si deux packs ont le même nom, le premier garde son nom et le second reçoit un
alias suffixé par sa source ; si le nom est déjà pris par l’auto-évolution,
l’entrée existante est conservée et le pack reçoit un alias suffixé par sa
source. Les deux versions restent lisibles. La source `mailflare` est distincte
de l’auto-évolution. Les compétences et commandes de l’auto-évolution ne sont
pas modifiées. Toujours 62 outils, 12 onglets et 21 scénarios par défaut.
Aucun outil, onglet, scénario ou droit nouveau.
Aucune synchronisation GitHub automatique n’existe.

## Licence

GNU Affero General Public License v3.0 (AGPL-3.0), projet Mailflare de
Cowork.inc. Voir `LICENSE`, `NOTICE.md` et `provenance.md`.
