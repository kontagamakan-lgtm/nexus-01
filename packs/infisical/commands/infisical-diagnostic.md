---
name: infisical-diagnostic
description: Diagnostiquer un problème Infisical sans exposer de secret : version, authentification, permission, chemin, configuration Agent, MCP en lecture seule et licences.
---
# Commande /infisical-diagnostic

Symptôme ou erreur à analyser : {{prompt}}

## Démarche

1. Lire les fiches du pack Infisical avec `skill_read` selon le symptôme : installation et CLI, Agent, API, contrôle d’accès ou auto-hébergement.
2. Masquer immédiatement toute valeur suspecte dans la demande : jeton, en-tête d’autorisation, variable d’environnement Infisical, secret client ou mot de passe. Ne pas répéter une valeur reçue.
3. Qualifier le symptôme : commande introuvable, version ancienne, refus d’authentification, permission insuffisante, chemin introuvable, format de sortie inattendu, Agent qui n’écrit pas, ou échec réseau.
4. Vérifier dans l’ordre : version de la CLI, point d’entrée ou hébergement, identité machine utilisée, projet, environnement, dossier, permission de lecture, puis expiration ou révocation du jeton.
5. Pour l’Agent, contrôler le YAML, le type d’authentification, le modèle Go, les droits du répertoire de sortie, l’option d’arrêt après authentification et la révocation à l’arrêt.
6. Pour un échec d’API, vérifier le code HTTP, l’en-tête d’autorisation et le corps masqué ; ne jamais afficher le jeton ni la valeur d’un secret.
7. Pour un diagnostic MCP, vérifier que le serveur officiel est en version 0.1.0, que seuls les outils de lecture sont autorisés, que le masquage des valeurs est actif et que chaque appel reste confirmé et audité.
8. Distinguer un problème de licence ou d’édition d’un problème de configuration ; ne pas contourner une permission par un rôle plus large.
9. Conclure par la cause la plus probable, la correction minimale et un contrôle de non-régression sans valeur réelle.

## Format attendu

- Symptôme reformulé et valeurs sensibles déjà masquées.
- Causes possibles classées par probabilité, avec le contrôle associé.
- Correction proposée, sans élargir les droits ni écrire de secret dans un fichier ou un journal.
- Contrôle final et limites de licence éventuelles.
- Rappel : ce diagnostic ne modifie pas les fournisseurs, les pools de clés ni les serveurs MCP de NEXUS-01.
