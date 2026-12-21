# Adaptateur externe Stickman Vidéo

Outil local optionnel, séparé de NEXUS-01 et hors Electron. Le noyau NEXUS-01 ne
l’installe pas, ne le lance pas et ne l’importe pas. Vous l’exécutez à la main, dans
votre propre environnement. Aucun asset lourd n’est copié dans l’application.

## Ce que fait l’adaptateur

- `doctor` : vérifie Python 3.10 ou plus, Node 20 ou plus, `ffmpeg`, `ffprobe`, le
  dossier du dépôt source, `scripts/autopilot.mjs`, les références et les modules Node
  locaux `@napi-rs/canvas` et `sharp`. Aucun téléchargement, aucune installation,
  aucune écriture.
- `inventory` : lit les styles A1–A10 et B1–B10 dans `style-selection.md` et les
  modèles de miniatures T01–T20 dans `thumbnail-templates.json`. Lecture seule.
- `run` : relaie une commande autorisée à `node scripts/autopilot.mjs` dans le dossier
  du dépôt source. Refuse `approve` et `deliver`, qui restent des actes humains, ainsi
  que toute commande inconnue. Ne fournit aucune clé, aucun budget et aucun accord.

## Installation opt-in du moteur source

L’adaptateur ne contient pas le moteur de rendu. Installez-le séparément depuis le
dépôt `doorlessai/stickman-video-director`, version épinglée, par exemple sous
`%USERPROFILE%\.nexus-stickman\stickman-video-director`. Le dossier attendu est
`skills/directing-stickman-videos`. Installez ses dépendances Node locales
(`@napi-rs/canvas`, `sharp`) dans ce dossier, avec Node 20 ou plus, Python 3, FFmpeg et
FFprobe. NEXUS-01 n’exécute jamais ces commandes à votre place.

Pour une application empaquetée, copiez `tools/stickman-engine/` hors de l’application,
par exemple sous `%USERPROFILE%\NEXUS-01-stickman`, ou lancez les scripts depuis le
dépôt source. Le dossier `tools/` n’est pas embarqué dans l’installateur.

Variables d’environnement reconnues :

- `NEXUS_STICKMAN_SKILL_DIR` : chemin absolu vers
  `skills/directing-stickman-videos` du dépôt source. Défaut :
  `%USERPROFILE%\.nexus-stickman\stickman-video-director\skills\directing-stickman-videos`.
- `NEXUS_STICKMAN_NODE` : chemin de `node.exe` si `node` n’est pas dans le `PATH`.

## Sélection légère externe (optionnelle)

`selection/` fournit un petit jeu portable, hors bundle : 3 polices OFL 1.1
(`ArchivoBlack.ttf`, `ComicNeue-Regular.ttf`, `Nunito.ttf`) avec leurs fichiers
`OFL-*.txt` et `fonts/provenance.json`, et 5 sons CC0 1.0 exportés par
`scripts/audio-library.mjs export` du dépôt source avec `audio-selection.json`,
`CREDITS.md`, leurs preuves d’acquisition et le texte CC0 1.0. L’ensemble des médias
et preuves pèse 441 925 octets (moins de 0,5 Mo avec les descriptions). L’adaptateur
ne le charge pas automatiquement ; le moteur source installé garde sa bibliothèque
complète. Cette sélection sert de kit de départ léger pour les sous-titres, les titres
et quelques sons courts. Détails et empreintes : `selection/README.md`.

## Exemples

```powershell
python stickman_engine.py doctor
python stickman_engine.py inventory
python stickman_engine.py run -- doctor
python stickman_engine.py run -- style-check --style B1 --ratio 16:9
```

Chaque commande affiche un JSON sur la sortie standard. Code 0 : succès ou diagnostic
rendu. Code 2 : erreur d’entrée ou prérequis manquant. `run` renvoie le code et la
sortie du moteur local.

## Portes humaines

- Un aperçu local d’environ 20 secondes (60 secondes au maximum) précède tout rendu
  complet.
- L’approbation (`approve`) et la livraison (`deliver`) se lancent directement dans le
  moteur source après accord humain explicite. L’adaptateur les refuse.
- Aucun appel payant, aucun téléchargement et aucune publication ne sont autorisés par
  défaut.
- Les licences des médias du dépôt source (polices OFL, audio CC0, CC BY 4.0 ou
  CC BY 3.0) restent séparées de la licence MIT du code. La sélection légère
  `selection/` ne contient que des polices OFL 1.1 et des sons CC0 1.0 avec leurs
  preuves ; aucune bibliothèque audio, aucune police et aucune image ne sont copiées
  dans l’application ni dans son bundle.

## Wrapper MCP local (optionnel, lecture seule)

`mcp_server.py` expose deux outils en lecture seule sur stdio, sans dépendance Python :
`stickman_doctor` et `stickman_inventory`. Il utilise le protocole JSON-RPC 2.0, une
ligne par message. Il n’expose ni rendu, ni écriture, ni réseau. Il n’est pas
enregistré automatiquement dans NEXUS-01 : ajoutez-le à la main dans l’onglet MCP si
vous le souhaitez, avec la commande `python` et l’argument
`chemin\vers\mcp_server.py`. Les outils agent de NEXUS-01 restent au nombre de 62.

```powershell
python mcp_server.py
```

## Risques et limites

- Node, Python, FFmpeg, `@napi-rs/canvas` et `sharp` sont des dépendances externes :
  vous devez les installer, les mettre à jour et accepter leur surface d’attaque.
- Le moteur source peut appeler des services ou des fournisseurs d’image, de voix ou
  de vidéo. Ses règles d’accord, de budget et de licence continuent de s’appliquer.
- L’adaptateur ne mesure pas la qualité d’une vidéo et ne prouve aucun droit. Il
  vérifie des prérequis et lit des références.
- Les captures, vidéos et assets de démonstration du dépôt source ne sont pas copiés.
