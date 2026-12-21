# Adaptateur externe Design DNA

Outil Python optionnel, séparé de NEXUS-01 et hors Electron. Le noyau NEXUS-01 ne
l’installe pas, ne le lance pas et ne l’importe pas. Vous l’exécutez à la main, dans
votre propre environnement, après avoir accepté ses dépendances et ses risques.

## Capacités

- `measure` : dimensions, format, mode, SHA-256, couleurs dominantes avec Pillow.
- `compare` : identité des octets et identité des pixels, pixels modifiés, MAE et RMSE
  avec Pillow et numpy. SSIM n’est pas calculé.
- `export-svg` : export SVG d’un modèle JSON, sans navigateur.
- `render` : rendu PNG d’un modèle JSON avec Chromium/Playwright, JavaScript désactivé
  et requêtes réseau HTTP(S) bloquées.
- `bundle` : bundle portable `.dnab` (archive ZIP non chiffrée) avec manifeste et
  empreintes SHA-256.
- `verify-bundle` : contrôle du manifeste, des tailles, des empreintes et des chemins.
- `unbundle` : extraction sûre d’un bundle vérifié dans un dossier sans écrasement.
- `doctor` : état de Python, Pillow, numpy, Playwright et Chromium.

## Installation opt-in

Prérequis : Python 3.11 ou plus récent.

```powershell
cd tools/design-dna-engine
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m playwright install chromium
python design_engine.py doctor
```

Sous Linux ou macOS, adaptez l’activation du venv. NEXUS-01 n’exécute jamais ces
commandes à votre place.

## Exemples

```powershell
python design_engine.py measure --image affiche.png
python design_engine.py compare --a avant.png --b apres.png
python design_engine.py export-svg --model modele.json --out modele.svg
python design_engine.py render --model modele.json --out rendu.png
python design_engine.py bundle --model modele.json --passport passeport.json --out modele.dnab
python design_engine.py verify-bundle --bundle modele.dnab
python design_engine.py unbundle --bundle modele.dnab --out dossier-extraction
```

Chaque commande affiche un JSON sur la sortie standard. Code 0 : succès. Code 1 :
différence demandée par `--fail-on-diff` ou bundle invalide. Code 2 : erreur d’entrée
ou dépendance absente.

## Modèle JSON accepté

```json
{
  "name": "Affiche test",
  "canvas": { "width": 320, "height": 180, "background": "#ffffff" },
  "nodes": [
    {
      "id": "titre",
      "type": "text",
      "x": 20,
      "y": 30,
      "width": 280,
      "height": 50,
      "text": "Bonjour",
      "fontFamily": "Arial",
      "fontSize": 28,
      "fontWeight": "700",
      "color": "#111827",
      "align": "left"
    },
    {
      "id": "bande",
      "type": "rect",
      "x": 0,
      "y": 140,
      "width": 320,
      "height": 40,
      "fill": "#0ea5e9",
      "radius": 0
    }
  ]
}
```

Types de nœuds : `rect`, `circle`, `text`, `image`. Une image utilise un asset local
relatif limité au dossier du modèle ou à `--asset-root`, ou une data URI PNG/JPEG/WebP
bornée. Les URL distantes sont refusées.

## Format `.dnab`

Un bundle est une archive ZIP non chiffrée avec :

- `manifest.json` : format `nexus-dnab`, version 1, date, nom, licence, liste des
  fichiers avec taille et SHA-256 ;
- `model.json` : modèle JSON fourni ;
- `passport.json` : passeport JSON optionnel ;
- `assets/...` : ressources locales optionnelles.

Un bundle ne contient pas de secret par défaut. Vérifiez toujours `verify-bundle`
avant de l’ouvrir ou de le partager. `unbundle` refuse les chemins absolus, les
remontées `..`, les liens symboliques et les fichiers déjà présents.

## Risques et limites

- Python, pip, Pillow, numpy, Playwright et Chromium sont des dépendances externes :
  vous devez les installer, les mettre à jour et accepter leur surface d’attaque.
- Chromium est un moteur complet. Le rendu désactive JavaScript et bloque les requêtes
  HTTP(S), mais il reste un processus séparé à exécuter avec un compte limité.
- Les mesures de couleurs viennent des pixels réellement décodés. L’identification
  d’une police reste hors de portée sans fichier ou mesure de référence.
- Un bundle `.dnab` n’est ni signé ni chiffré ; les empreintes détectent une
  modification accidentelle, pas un adversaire qui réécrit aussi le manifeste.
- Les modèles PDF, PSD, Figma, les interfaces live, le mouvement et la 3D ne sont
  pas pris en charge.
