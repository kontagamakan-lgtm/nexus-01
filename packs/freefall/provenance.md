# Provenance — Pack Freefall

## Source

- Dépôt amont : `walidboulanouar/freefall` (https://github.com/walidboulanouar/freefall)
- Version observée : 0.3.0
- Commit observé : `67d3757`
- Licence : MIT, Copyright (c) 2026 Freefall contributors (texte dans `LICENSE`)
- Date d’analyse : décembre 2026

## Éléments retenus

Les fiches françaises s’inspirent des principes et garde-fous publics du dépôt
amont, sans copie littérale :

- `safety/killswitch.py`, `safety/acting.py`, `interrupt.py` → double Échap,
  arrêt d’urgence, verrou d’action unique ;
- `decide/local.py`, `safety/gate.py` → détecteur local de risque ;
- `clock.py` → chronométrage multi-phases ;
- `app_notes.py` → notes contextuelles par domaine ou outil ;
- `tasks/routines.py`, `server/routines.py` → routines révisées ;
- `brain/stream_guard.py` → garde de flux SSE ;
- `redact.py` → masquage étendu des secrets ;
- `audio/vad.py`, `utterance.py`, `local_speech.py` → dictée locale et lecture
  vocale optionnelles ;
- `catalog.py`, `tested_models.json`, `model_picks.json`, `first_model.py` →
  métadonnées de capacités en lecture seule ;
- serveur MCP `freefall mcp` → préréglage MCP optionnel, externe, liste blanche.

Les fiches sont des adaptations françaises originales ; elles ne sont pas une
copie littérale des textes anglais et ne contiennent aucun code amont.

## Éléments écartés du dépôt source

- Tout script Python, Swift, Rust, shell, PowerShell ou batch.
- Tout runtime ONNX, tout modèle lourd, tout binaire Freefall ou installeur MSI.
- Tout hook, serveur MCP embarqué, plugin ou nouvel outil agent.
- Toute synchronisation automatique avec GitHub.
- Toute importation du classement Freefall comme classement NEXUS-01.
- Toute modification de l’auto-évolution, de ses cycles ou de ses propositions.

## Mise à jour manuelle

1. Choisir une nouvelle version du dépôt source et relever son commit.
2. Comparer les principes amont avec les fiches françaises et rapporter les
   changements utiles dans une adaptation relue.
3. Mettre à jour `manifest.json` (version et nouvelles empreintes SHA-256),
   `provenance.md` et la version du pack.
4. Archiver ou retirer l’ancienne entrée importée, puis réimporter explicitement
   après revue avec `allowRepin: true` si l’épingle locale doit être remplacée.
   Aucune mise à jour automatique n’est effectuée.
