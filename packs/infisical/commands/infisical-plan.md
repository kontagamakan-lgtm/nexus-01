---
name: infisical-plan
description: Établir un plan pour choisir la méthode Infisical adaptée : identité machine, livraison des secrets, diagnostic, contrôle d’accès et limites de licence.
---
# Commande /infisical-plan

Demande à traiter : {{prompt}}

## Démarche

1. Lire les fiches du pack Infisical avec `skill_read` : `infisical-installation-cli`, `infisical-agent`, `infisical-api`, `infisical-controle-acces` et `infisical-auto-hebergement`.
2. Reformuler le besoin en une phrase : qui a besoin du secret, où, combien de temps, pour quel environnement et avec quelle contrainte de plateforme.
3. Choisir la méthode la plus simple qui répond au besoin : CLI ponctuelle, Agent pour un service long, API v4 pour un appel direct ou synchronisation manuelle vers un pool de clés NEXUS-01.
4. Définir l’identité machine dédiée : nom, périmètre projet, environnement, dossier, droits minimaux et procédure de rotation ou de révocation.
5. Décrire la livraison : variables injectées, fichier temporaire protégé ou fichier rendu par l’Agent, avec nettoyage ou révocation à l’arrêt.
6. Pour un service long, préciser l’option d’arrêt après authentification ou de révocation à l’arrêt selon le cas.
7. Lister les points de diagnostic : version de la CLI, accès au projet, permission, chemin, format de sortie, journal sans secret.
8. Vérifier les limites de licence et d’édition avant de recommander une fonction avancée.
9. Rappeler que ce plan ne configure pas les fournisseurs de NEXUS-01, qui lisent leurs clés dans leur stockage chiffré et leurs pools, et que les commandes proposées ne donnent aucun droit supplémentaire.
10. Ne jamais demander ni afficher une valeur de secret, un jeton ou un secret client.

## Format attendu

- Besoin et périmètre en deux lignes.
- Méthode recommandée et alternative écartée avec sa raison.
- Identité machine : périmètre, permissions, rotation et révocation.
- Étapes de mise en œuvre numérotées, avec commandes ou fichiers à préparer sans valeur réelle.
- Diagnostic et critères de réussite.
- Limites de licence et rappel que NEXUS-01 n’est pas configuré par ce plan.
