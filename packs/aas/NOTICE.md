# Notice du pack AAS adapté

Source principale : Agentic Awesome Skills (AAS), https://github.com/sickn33/agentic-awesome-skills
Consulté et revérifié le 20 décembre 2026. Les fiches sources (SKILL.md) ont été lues puis adaptées en
français pour NEXUS-01. Ce ne sont pas des copies en bloc.

## Licences vérifiées

- Sources importées avec licence amont explicite :
  - `writing-great-skills` (Matt Pocock) : MIT ;
  - `skill-suggester` (mskadu/opencode-agent-skills) : MIT ;
  - `loop-library` (Forward Future) : MIT ;
  - `cc-skill-continuous-learning` (affaan-m/everything-claude-code) : MIT, vérifié dans le fichier `LICENSE` du dépôt amont (Copyright (c) 2026 Affaan Mustafa) ;
  - `accessibility-compliance-accessibility-audit` (rmyndharis/antigravity-skills) : MIT, vérifié dans le fichier `LICENSE` du dépôt amont (Copyright (c) 2024 Seth Hobson, Copyright (c) 2026 Yudhi Armyndharis) ;
  - `agent-evaluation` (vibeforge1111/vibeship-spawner-skills) : Apache-2.0 ; voir `LICENSE-APACHE-2.0` ;
  - `skill-security-audit` (sandbaseai/awesome-workbuddy) : CC0-1.0, crédité par courtoisie.
- Contenus AAS originaux : le dépôt AAS place ses textes originaux sous CC BY 4.0 (`LICENSE-CONTENT` et `TERMS.md`), sauf avis amont plus spécifique. Les fiches `audit-agent-run-evidence`, `agent-evaluation-reporting`, `ai-prompt-regression-testing`, `agent-handoff-report` et `resumable-implementation-contracts` déclarent `source: self` et ne figurent pas dans les imports externes AAS. La fiche `windows-shell-reliability` est une contribution communautaire directe au dépôt AAS (PR #386) sans import externe déclaré. Elles restent donc sous CC BY 4.0 ; voir `LICENSE`.
- `recallmax` : la licence par défaut CC BY 4.0 n’est pas prouvée. La fiche AAS est un import communautaire (`source: community`) sans champ `license`. L’enregistrement d’import AAS (`data/source-credits.json`) indique `license: null` et aucun fichier de licence suivi. Le dépôt amont `christopherlhammer11-ai/recallmax` n’a pas de fichier `LICENSE`, GitHub n’y détecte aucune licence et seul son `package.json` contient `"license": "MIT"`. Cette déclaration isolée ne fournit ni le texte ni l’avis de licence attendu. La fiche `relais-contexte` qui en dérive est donc marquée « licence non établie » et ne doit pas être réutilisée hors de ce pack sans clarification de l’auteur.
- Notices MIT à conserver : Matt Pocock (`writing-great-skills`), mskadu (`skill-suggester`), Forward Future (`loop-library`), Copyright (c) 2026 Affaan Mustafa (`cc-skill-continuous-learning`), Copyright (c) 2024 Seth Hobson et Copyright (c) 2026 Yudhi Armyndharis (`accessibility-compliance-accessibility-audit`). Le texte MIT est dans `LICENSE-MIT`.
- Les adaptations françaises originales sont proposées sous CC BY 4.0 ; les éléments dérivés gardent la licence de leur source. Le pack est à licences mixtes ; cette notice fait foi avec `LICENSE`, `LICENSE-MIT` et `LICENSE-APACHE-2.0`.

Adaptations apportées pour NEXUS-01 :

- réécriture en français, vocabulaire simplifié et consignes en phrases courtes ;
- suppression des liens externes, des blocs de code, des scripts Bash/Python/JavaScript et des commandes CLI non applicables ;
- remplacement des sous-agents et des références à git par les traces, checkpoints, propositions et preuves NEXUS ;
- alignement sur les limites et outils NEXUS : compétence = texte de méthode, sans script, sans nouvel outil, sans autorité sur la sécurité ;
- conservation des critères de preuve, des limites et des cas « ne pas utiliser ».

| Nom NEXUS | Source AAS | Auteur ou dépôt source déclaré | Licence | Adaptation principale |
| --- | --- | --- | --- | --- |
| `redaction-competences` | `writing-great-skills` | Matt Pocock, mattpocock/skills | MIT | Retrait de GLOSSARY.md et des métadonnées ; reformulation française et lien avec `skill_read` et la revue des compétences. |
| `evaluation-agent` | `agent-evaluation` | vibeship-spawner-skills | Apache-2.0 | Retrait du bloc JavaScript et du lien architecture-sketches ; lien avec les 21 scénarios et l’auto-évolution. |
| `preuves-execution` | `audit-agent-run-evidence` | Source `self` AAS | CC BY 4.0 (contenu original AAS) | Texte seul, vocabulaire NEXUS : traces, checkpoints, approbations, registre de preuves. |
| `rapport-evaluation` | `agent-evaluation-reporting` | Whxuan0701 (`source: self` AAS) | CC BY 4.0 (contenu original AAS) | Adaptation du registre des résultats et des portes de décision au harnais d’évaluation. |
| `regression-prompts` | `ai-prompt-regression-testing` | Ranjeet2063 (`source: self` AAS) | CC BY 4.0 (contenu original AAS) | Retrait des commandes CLI et du script Python ; registre et limites du juge conservés. |
| `rapport-relai` | `agent-handoff-report` | armanberkcan (`source: self` AAS) | CC BY 4.0 (contenu original AAS) | Sous-agents et git remplacés par les traces, checkpoints et preuves NEXUS. |
| `relais-contexte` | `recallmax` | christopherlhammer11-ai | **Non établie** (voir note `recallmax`) | Retrait des liens externes ; texte seul, lien avec `context_manage`, checkpoints et Obsidian. |
| `audit-extension-externe` | `skill-security-audit` | sandbaseai/awesome-workbuddy | CC0-1.0 | Texte seul, sans script ; grille alignée sur l’audit déterministe NEXUS. |
| `lecons-session` | `cc-skill-continuous-learning` | affaan-m/everything-claude-code (Affaan Mustafa) | MIT (dépôt amont ; voir `LICENSE-MIT`) | Retrait du script Bash/Python ; sortie en brouillon proposé, jamais écrite seule. |
| `suggestions-competences` | `skill-suggester` | mskadu/opencode-agent-skills | MIT | Chemin OpenCode remplacé par les traces et exports NEXUS ; lecture seule et proposition. |
| `shell-windows-fiable` | `windows-shell-reliability` | terryspitz (contribution directe AAS, PR #386) | CC BY 4.0 (contenu original AAS) | Blocs de commandes retirés ; règles PowerShell et `shell_run` en texte seul. |
| `audit-accessibilite` | `accessibility-compliance-accessibility-audit` | rmyndharis/antigravity-skills (Seth Hobson, Yudhi Armyndharis) | MIT (dépôt amont ; voir `LICENSE-MIT`) | Lien vers le playbook absent retiré ; lien avec le travail WCAG 2.2 AA NEXUS. |
| `boucles-bornees` | `loop-library` | Forward Future, Forward-Future/loop-library | MIT | Catalogue externe absent retiré ; règles réécrites pour le garde-fou d’autonomie NEXUS. |
| `contrats-reprise` | `resumable-implementation-contracts` | ShianMike (`source: self` AAS) | CC BY 4.0 (contenu original AAS) | Références git et CLI retirées ; adaptation aux checkpoints et à la mémoire projet NEXUS. |

Le pack ne contient que du Markdown. Aucun script, hook, binaire ou outil agent supplémentaire.
Le pack local est synchronisé automatiquement au démarrage de NEXUS-01 et l’import manuel reste disponible, après audit, avec manifeste et épingles SHA-256 dans `pack-pins.json`.

Licences présentes dans ce dossier : `LICENSE` (CC BY 4.0), `LICENSE-APACHE-2.0`, `LICENSE-MIT`.
La fiche `relais-contexte` (source `recallmax`) reste signalée comme licence non établie.
