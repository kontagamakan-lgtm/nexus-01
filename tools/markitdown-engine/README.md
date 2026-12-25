# Adaptateur externe MarkItDown

Adaptateur Python optionnel pour NEXUS-01. Il utilise la bibliothèque
[MarkItDown](https://github.com/microsoft/markitdown), licence MIT, Copyright Microsoft
Corporation. Par défaut, NEXUS-01 ne l’installe pas et ne télécharge aucun paquet ; l’assistant de premier démarrage peut toutefois installer la CLI MarkItDown dans un venv isolé (voir ci-dessous).

## Installation automatique par l’assistant NEXUS-01

Au premier démarrage, le bouton « Installer les outils manquants » installe la CLI MarkItDown
si elle est absente : Python 3.10 à 3.14 est utilisé s’il est déjà présent, sinon
`Python.Python.3.14` est installé avec winget (UAC possible). NEXUS-01 crée ensuite le venv
`%USERPROFILE%\NEXUS-01-markitdown\.venv`, y installe
`markitdown[pdf,docx,pptx,xlsx,xls,outlook]>=0.1.9,<0.2.0` et définit la variable utilisateur
`NEXUS_MARKITDOWN_BIN` vers `Scripts\markitdown.exe`. Aucun serveur MCP (`markitdown-mcp`)
n’est installé ni activé par cet assistant ; il reste à configurer manuellement.

## Installation opt-in

Prérequis : Python 3.10 à 3.14.

```powershell
cd tools/markitdown-engine
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python markitdown_engine.py --doctor
```

Sous Linux ou macOS, adaptez l’activation du venv. Les extras installés sont locaux :
`pdf`, `docx`, `pptx`, `xlsx`, `xls` et `outlook`. Les plugins, l’OCR cloud, l’audio,
YouTube et Azure ne sont pas activés.

## Application empaquetée (installateur ou version portable)

Le dossier `tools/` n’est pas embarqué dans l’application empaquetée (`build.files` dans
`package.json` contient seulement `dist`, `electron`, `packs`, `LICENSE` et `package.json`).
Le chemin par défaut `tools/markitdown-engine/markitdown_engine.py` fonctionne donc
seulement depuis le dépôt source. Dans l’application installée, utilisez l’une des deux
méthodes suivantes.

### Méthode 1 : CLI MarkItDown sur le PATH

Installez MarkItDown dans un environnement Python, puis rendez la commande `markitdown`
disponible avant de lancer NEXUS-01 :

```powershell
python -m venv "$env:USERPROFILE\markitdown-venv"
& "$env:USERPROFILE\markitdown-venv\Scripts\python.exe" -m pip install "markitdown[pdf,docx,pptx,xlsx,xls,outlook]>=0.1.9,<0.2.0"
$env:Path = "$env:USERPROFILE\markitdown-venv\Scripts;$env:Path"
markitdown --version
```

NEXUS-01 détecte `markitdown` sur le PATH. Pour une application lancée depuis le menu
Démarrer, ajoutez `%USERPROFILE%\markitdown-venv\Scripts` au PATH utilisateur, puis
fermez et relancez NEXUS-01. Sans modifier le PATH, vous pouvez plutôt définir
`NEXUS_MARKITDOWN_BIN` avec le chemin complet de `markitdown.exe`. Les fichiers `.cmd` et
`.bat` sont refusés.

### Méthode 2 : adaptateur Python copié hors de l’application

Copiez `markitdown_engine.py` et `requirements.txt` depuis le dépôt source vers un dossier
permanent, par exemple `%USERPROFILE%\NEXUS-01-markitdown`. Créez le venv et installez les
dépendances dans ce dossier, puis définissez `NEXUS_MARKITDOWN_ENGINE` vers le script copié
et `NEXUS_MARKITDOWN_PYTHON` vers le `python.exe` du venv :

```powershell
$dir = "$env:USERPROFILE\NEXUS-01-markitdown"
New-Item -ItemType Directory -Force $dir | Out-Null
Copy-Item .\tools\markitdown-engine\markitdown_engine.py $dir
Copy-Item .\tools\markitdown-engine\requirements.txt $dir
python -m venv "$dir\.venv"
& "$dir\.venv\Scripts\python.exe" -m pip install -r "$dir\requirements.txt"
[Environment]::SetEnvironmentVariable('NEXUS_MARKITDOWN_ENGINE', "$dir\markitdown_engine.py", 'User')
[Environment]::SetEnvironmentVariable('NEXUS_MARKITDOWN_PYTHON', "$dir\.venv\Scripts\python.exe", 'User')
```

Fermez puis relancez NEXUS-01 pour que l’application lise les nouvelles variables.
`NEXUS_MARKITDOWN_ENGINE` doit contenir un chemin absolu vers le fichier `.py` copié.
`NEXUS_MARKITDOWN_PYTHON` pointe vers le `python.exe` du venv. Si seul
`NEXUS_MARKITDOWN_ENGINE` est défini, l’adaptateur utilise `NEXUS_PYTHON` ou le `python`
du PATH ; définir les deux variables est recommandé. Vérifiez l’installation :

```powershell
& "$env:USERPROFILE\NEXUS-01-markitdown\.venv\Scripts\python.exe" "$env:USERPROFILE\NEXUS-01-markitdown\markitdown_engine.py" --doctor
```

La sortie doit contenir `"ok": true`.

## Utilisation avec NEXUS-01

L’adaptateur est externe au processus Electron. Il cherche le moteur dans cet ordre :

1. `NEXUS_MARKITDOWN_BIN` : chemin de `markitdown.exe` ou d’un script. Les fichiers `.cmd`
   et `.bat` sont refusés.
2. Adaptateur Python, si `NEXUS_MARKITDOWN_PYTHON` ou `NEXUS_MARKITDOWN_ENGINE` est défini.
   Python vient de `NEXUS_MARKITDOWN_PYTHON`, puis de `NEXUS_PYTHON`, puis de `python`
   (Windows) ou `python3` (Linux/macOS). Le script vient de `NEXUS_MARKITDOWN_ENGINE`,
   sinon de `tools/markitdown-engine/markitdown_engine.py` (dépôt source seulement).
3. CLI du venv géré par l’assistant : `%USERPROFILE%\NEXUS-01-markitdown\.venv\Scripts\markitdown.exe`.
4. CLI `markitdown` trouvée sur le PATH.

Depuis le dépôt source, `NEXUS_MARKITDOWN_PYTHON` avec le `python.exe` du venv suffit :
NEXUS-01 utilise automatiquement `tools/markitdown-engine/markitdown_engine.py`.
Dans l’application empaquetée, le dossier `tools/` est absent : utilisez la méthode 1
(CLI) ou la méthode 2 (`NEXUS_MARKITDOWN_ENGINE` vers la copie externe du script).

L’adaptateur n’accepte qu’un fichier local du dossier autorisé. Les URI réseau, les
plugins et les clients LLM sont désactivés. Si Python ou MarkItDown manque, NEXUS-01
garde son extracteur intégré.

## Conversion manuelle

```powershell
python markitdown_engine.py "C:\travail\rapport.pdf"
python markitdown_engine.py --doctor
```

## Tests optionnels

Les tests `test/markitdown-real.test.ts` convertissent un vrai fichier XLS et un vrai
fichier Outlook MSG. Ils sont ignorés si MarkItDown n’est pas installé. Avec le venv :

```powershell
$env:NEXUS_MARKITDOWN_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe)
npx vitest run test/markitdown-real.test.ts
```
