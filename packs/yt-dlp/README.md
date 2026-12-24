# Pack yt-dlp

Compétences et commandes Markdown originales pour préparer une demande de
téléchargement de média, vérifier les droits, choisir une qualité fixe et
contrôler les fichiers produits par NEXUS-01.

- Synchronisé automatiquement au démarrage de NEXUS-01 ; import manuel
  toujours disponible depuis l’onglet Revue (catalogue des packs) pour
  réimporter ou réparer un élément, sans jamais écraser une entrée existante.
  En cas de doublon entre packs, le premier garde son nom et le second reçoit
  un alias suffixé par sa source ; si le nom est déjà pris par
  l’auto-évolution, l’entrée existante est conservée et le pack reçoit un
  alias suffixé par sa source. Les deux versions restent lisibles.
- Aucun script, aucun binaire, aucune entrée écrasée.
- Source distincte de l’auto-évolution : les compétences et commandes
  d’auto-évolution restent normales et ne sont jamais modifiées par ce pack.
- yt-dlp reste un outil externe optionnel, installé et mis à jour uniquement
  par l’utilisateur depuis l’assistant des outils externes (SHA-256 vérifiée).
- Les opérations réelles passent par la carte « Télécharger un média » de
  l’onglet Documents et OCR, ou plus tard par le serveur MCP local strict.
