---
name: shell-windows-fiable
title: Fiabiliser shell_run sous Windows
description: Utiliser pour préparer ou diagnostiquer une commande shell_run sous Windows : chemins avec espaces, encodage, redirections PowerShell, variables d’environnement et pièges des binaires. Texte seul, sans bloc de commande.
tags: windows, powershell, shell, encodage, chemins
related: audit-extension-externe
---

# Fiabiliser shell_run sous Windows

NEXUS utilise PowerShell par défaut sous Windows pour `shell_run`. Toute commande passe par une confirmation humaine et reste dans le dossier autorisé. Cette méthode donne des règles de prudence à appliquer avant de proposer une commande. Elle ne contient aucun bloc de commande à copier.

## Quand l’utiliser

- Préparer une commande `shell_run` sous Windows.
- Diagnostiquer un chemin introuvable, un log illisible, une redirection étrange ou un binaire qui échoue.
- Expliquer pourquoi une commande qui marche dans un terminal ne marche pas dans un autre shell.

Ne pas l’utiliser pour contourner une confirmation, élever les droits ou modifier les réglages système sans demande.

## 1. Connaître le shell et sa version

- Vérifier si `shell_run` utilise PowerShell 7 ou Windows PowerShell 5.1 avant de supposer un comportement de redirection ou d’opérateur.
- PowerShell 7.4 et suivants préservent les octets de la sortie d’un programme natif lors d’une redirection. Les versions plus anciennes peuvent réécrire cette sortie et produire un fichier illisible.
- Les opérateurs d’enchaînement conditionnel ne fonctionnent pas de la même façon dans toutes les versions. En cas de doute, lancer une seule commande confirmée à la fois et lire le code de sortie.
- Ne pas changer la politique d’exécution ni les réglages globaux du système pour faire passer une commande.

## 2. Encodage et redirections

- Préférer la redirection native quand elle produit un fichier lisible avec la version de PowerShell en cours.
- Si un journal est illisible à cause d’une ancienne redirection, le convertir explicitement en UTF-8 avant de le relire.
- Pour capturer ensemble la sortie standard et les erreurs d’un programme natif, rediriger les erreurs vers la sortie avant d’écrire dans un fichier encodé en UTF-8.
- Après une redirection, relire le fichier avec `fs_read_text` ou vérifier sa taille avant de conclure que la commande a réussi.
- Ne pas supposer qu’une sortie vide signifie « rien à signaler » : elle peut venir d’un échec d’encodage ou d’un programme introuvable.

## 3. Chemins et espaces

- Entourer de guillemets tout chemin qui peut contenir un espace, des parenthèses ou des accents.
- Dans PowerShell, si le chemin d’un exécutable est entre guillemets, l’appeler avec l’opérateur d’appel `&` pour qu’il soit exécuté comme programme et non comme texte.
- Préférer les chemins relatifs au dossier autorisé quand c’est possible. Vérifier le dossier courant avant une commande qui écrit.
- Pour un chemin contenant des caractères spéciaux, utiliser les paramètres qui acceptent un chemin littéral quand la commande le permet.
- Pour les chemins très longs, Windows peut s’arrêter vers 260 caractères. Si l’erreur le confirme, utiliser le préfixe de chemin étendu prévu par Windows, sans changer le fichier cible.

## 4. Commandes PowerShell et binaires

- Dans une commande de méthode ou un script lisible, préférer les noms complets des applets de commande aux alias ou aux commandes habituelles du shell CMD. Les alias courts sont pratiques à la main mais moins robustes dans un texte enregistré.
- Ne pas mélanger les options de CMD avec les applets PowerShell : une option d’une commande CMD n’a pas forcément le même sens dans PowerShell.
- Vérifier l’existence du binaire avant de l’appeler. Un programme introuvable peut vouloir dire « absent du PATH » ou « nom différent ».
- Un programme natif peut renvoyer un code de sortie non nul sans que PowerShell signale une erreur. Lire le code de sortie séparément du texte affiché.
- Attention aux sorties volumineuses ou binaires dans le terminal : rediriger vers un fichier et lire seulement l’extrait utile.
- Ne pas mettre d’identifiant, de jeton ni de mot de passe sur la ligne de commande : il finirait dans la trace ou l’historique. Utiliser les outils prévus pour les secrets.

## 5. Erreurs fréquentes

- **« Le terme n’est pas reconnu »** : binaire absent du PATH ou faute de nom. Tester un chemin absolu ou corriger le PATH, sans installer de logiciel sans demande.
- **« Accès au chemin refusé »** : fichier ouvert ailleurs, droits insuffisants ou dossier protégé. Identifier le verrou ou la permission. Ne pas demander d’élévation par défaut.
- **Sortie illisible ou caractères étranges** : encodage de redirection d’une ancienne version. Réexporter en UTF-8 puis relire.
- **Commande réussie mais fichier absent** : vérifier que la redirection a bien été écrite dans le dossier autorisé et que la commande n’a pas échoué avant.
- **Guillemets perdus** : chemin avec espace non protégé ou appel sans opérateur d’appel dans PowerShell.

## 6. Règles NEXUS

- Toute commande reste soumise à la confirmation de l’utilisateur. Décrire son effet prévu avant de la proposer.
- Ne pas écrire hors du dossier autorisé et ne pas supprimer de fichier sans confirmation explicite.
- Ne pas lancer deux commandes lourdes en parallèle sans raison ; attendre le résultat de la première.
- En cas d’échec, lire l’erreur complète et corriger une cause à la fois. Ne pas enchaîner les variantes au hasard.
- Après une correction, donner la commande réellement lancée et son résultat observé, sans recopier de secret.

## Limites

- Les comportements varient selon la version de PowerShell, la configuration du poste et les binaires installés. Vérifier sur le poste cible.
- Cette méthode ne remplace pas un test réel de la commande ni l’avis de l’utilisateur sur les actions sensibles.
- Elle ne fournit pas de bloc de commande prêt à copier : les chemins, options et droits doivent être adaptés au dossier autorisé.
- Aucun diagnostic ne justifie d’élever les droits ou de désactiver une protection sans accord explicite.
