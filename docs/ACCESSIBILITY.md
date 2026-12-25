# Accessibilité de NEXUS-01

L'audit automatisé `test/accessibility.test.ts` (commande `npm run test:a11y`) vérifie les
règles de base sur les pages et composants principaux.

## Règles contrôlées

- Chaque bouton, lien et contrôle interactif possède un nom accessible (texte ou `aria-label`).
- Chaque champ de formulaire a un libellé associé (`label` avec `htmlFor`, ou `aria-label`).
- Les images ont un texte alternatif (`alt`), vide si l'image est décorative.
- Les `id` sont uniques dans une page.
- Aucun `tabindex` positif.
- Les boîtes de dialogue utilisent `role="dialog"`, `aria-modal` et un titre.
- Les landmarks (`main`, `nav`, etc.) sont présents.
- Les styles de focus visible et de réduction des animations (`prefers-reduced-motion`) existent
  dans `src/index.css`.
- Les onglets de la page Agent ont un panneau lié (`aria-controls`/`aria-labelledby`) et une
  navigation clavier aux flèches, Début et Fin.
- Les dialogues rendent le contenu de l'application inerte (`inert` sur `#app-content`) pendant
  leur ouverture.

## Corrections appliquées

- Quatre champs fournisseurs de secours dans `src/components/AgentSettings.tsx` ont reçu un
  `aria-label`.
- Le point de démarrage `.boot-dot` dans `index.html` est décoratif (`aria-hidden="true"`).
- Le texte indicatif (`placeholder`) a été contrasté à `#8796b0` dans `src/index.css`, soit un
  ratio de 6,16 sur le fond `#0d1422` (norme WCAG AA : 4,5 minimum).
- Le lien « Aller au contenu » donne le focus à `<main id="contenu">` (`tabIndex={-1}`) sans
  changer l'adresse.
- `Modal`, `ConfirmDialog` et `ApprovalHost` partagent `src/lib/use-dialog-focus.ts` : focus
  initial, piège Tab/Maj+Tab recalculé à chaque appui (boutons désactivés exclus), focus gardé
  dans la modale pendant l'état occupé, blocage du scroll et restauration du focus à la fermeture.
- `ApprovalHost` place le focus sur « Refuser » et rend son fond défilable sur petit écran.

### Audit WCAG 2.2 AA du 20 décembre 2026

- **2.4.7 Focus visible** : suppression des classes `outline-none` qui masquaient ou
  affaiblissaient le contour de focus ; le contour global de 2 px (`#22d3ee`) s'applique à tous
  les champs, boutons, onglets et liens.
- **2.4.11 Focus non masqué** : ajout de `scroll-padding-top: 6rem` pour que l'en-tête collant
  ne recouvre pas l'élément focalisé ou la cible du lien d'évitement.
- **2.5.8 Taille de la cible** : les boutons ont une cible minimale de 24 × 24 px (y compris les
  boutons icône « Fermer », « Supprimer », « Fermer le détail ») ; les champs et sélecteurs ont
  une hauteur minimale de 24 px ; les cases à cocher et radios sont dans des libellés d'au moins
  24 px de haut.
- **1.4.11 Contraste des composants** : les bordures des contrôles interactifs utilisent
  `#5b6b84` (3,54:1 sur `#0a0f19`, 3,40:1 sur `#0d1422`) au lieu de `#1b2437` (1,24:1) ; les
  bordures décoratives des cartes restent inchangées. L'ascenseur a aussi un contraste renforcé.
- **2.3.3 / préférences de mouvement** : l'animation du point de démarrage dans `index.html`
  respecte désormais `prefers-reduced-motion: reduce`.
- **4.1.2 / 4.1.3** : onglets Agent reliés à leur panneau avec navigation clavier ; messages de
  résultat du catalogue Revue, du pack Enquête, du corpus et du vérificateur annoncés avec
  `role="status"` ; dialogues isolés du reste de la page avec `inert` ; défilement des fonds de
  modale contenu (`overscroll-contain`).
- **2.5.1 / 2.5.2** : `touch-action: manipulation` sur les contrôles pour réduire les délais de
  double-tap ; aucune action ne dépend d'un geste de glissement ou d'un tracé.
- **3.3.7 / 3.3.8 / 1.4.12** : pas de ressaisie redondante identifiée, pas de test cognitif ni
  de CAPTCHA, collage autorisé dans les champs ; la mise en page responsive existante et le zoom
  navigateur restent disponibles.

Points non couverts : lecteur d'écran réel avec synthèse vocale (NVDA, JAWS, Narrator,
VoiceOver), totalité des 87 critères AA et chaque état de survol ou de pressage. La passe
manuelle du 20 décembre 2026 couvre le clavier, l'arbre d'accessibilité, le zoom 400 %,
l'espacement de texte et les contrastes des états dynamiques décrits ci-dessous.

## Compte rendu de la vérification manuelle

### Vérification du 20 décembre 2026 (Electron réel)

Passe faite dans l'application Electron réelle (Electron 45.7.0, build `dist/index.html`), avec
le preload et les canaux IPC réels, des données temporaires (trois modèles actif, inactif et en
quarantaine, une tâche, une proposition, fournisseur local lent puis injoignable) et une fenêtre
masquée. Fenêtre 1282×827 px CSS à 100 % ; zoom facteur 4 = 320×206 px CSS. Mesures par script
Electron/CDP temporaire, supprimé ensuite ; 9 pages et 12 onglets Agent, soit 21 vues.

**Clavier et arbre d'accessibilité (données lues par un lecteur d'écran)**

- Tab depuis le corps : « Aller au contenu » ; Entrée donne le focus à `main#contenu`, sans
  changer `#/console` ; le Tab suivant va à `#prompt`.
- Tab jusqu'à « Agent » puis Entrée : `#/agent`, titre « Agent · NEXUS-01 », `h1` « Agent »,
  focus sur `main#contenu` ; le Tab suivant va à l'onglet « Tâche et autonomie ».
- Onglets Agent : Flèche droite active « Planification » (panneau `agent-panel-schedule`,
  `aria-labelledby` lié), Fin va à « Atelier 3D », Flèche droite boucle sur « Tâche et
  autonomie », Début revient au premier onglet ; Tab depuis l'onglet actif entre dans le panneau
  (`#agent-prompt`).
- Modale « Ajouter un modèle » : focus initial « Fermer la fenêtre », `#app-content` inerte,
  `body` en `overflow: hidden` ; Tab va au champ `#model-name` ; Échap ferme, restaure le focus
  sur « Ajouter un modèle » et rétablit le défilement.
- Arbre d'accessibilité Chromium (CDP, rôles, noms et états exposés aux lecteurs d'écran) :
  20 contrôles sur Modèles, 18 sur Console à 400 %, 71 sur Agent/Évaluations (12 onglets nommés,
  « Évaluations » sélectionné), 0 contrôle interactif sans nom ; dialogue nommé « Ajouter un
  modèle ».
- État occupé Console (fournisseur lent) : le bouton « Exécuter » devient « Arrêter » et garde le
  focus ; la zone `role="status"` annonce « Interrogation de 1 modèle(s) en cours. » puis « Tâche
  terminée. Réponse retenue : Alpha. » ; le focus revient sur « Exécuter » à la fin.
- Défauts confirmés et corrigés : les 7 liens de navigation perdaient leur nom à 400 % (libellé
  en `hidden lg:inline`) → `aria-label` et `title` ; après une navigation, le focus restait dans
  la barre latérale → focus sur `main` ; aucun message de statut pour le début et la fin d'une
  exécution → zone `role="status"` persistante dans Console.
- Limite : aucun lecteur d'écran réel avec synthèse vocale (NVDA, JAWS, Narrator, VoiceOver) n'a
  été utilisé ; la vérification porte sur l'arbre d'accessibilité Chromium et des événements
  clavier réels.

**Zoom 400 %**

- Avant correction : débordements horizontaux sur Modèles (365 px pour 320 px visibles,
  54 éléments), Évolution (338), Évaluations (344), Documents (379), Compétences (371).
- Après correction : aucune des 21 vues ne déborde (`scrollWidth` ≤ 310 px, barre de défilement
  incluse) et aucun nom accessible ne manque. Modale d'ajout et confirmation : 278 px de large
  (16 à 294), défilement vertical du fond (682 px pour 207 px visibles) ; toast 288 px (6 à 294) ;
  erreur de formulaire et toast sans débordement.
- Corrections : `aria-label` et `title` sur les liens de navigation ; grille et cartes Modèles
  fluides (`grid-cols-1`, `min-w-0`, en-tête empilé, nom et identifiant qui reviennent à la ligne,
  statistiques et actions qui s'adaptent) ; grille Évolution `grid-cols-1` et `min-w-0`, bloc JSON
  défilable au clavier (`tabIndex={0}`, `aria-label`) ; `break-all` sur les chemins Hex et le
  dossier autorisé (Compétences) ; `break-words` sur le chemin Tesseract et l'index (Documents) ;
  `min-w-0`, grilles explicites et `break-words` (Évaluations).

**Espacement de texte (WCAG 1.4.12)**

- Injection à 100 % : `* { line-height: 1.5 !important; letter-spacing: 0.12em !important;
  word-spacing: 0.16em !important; }` et `p { margin-bottom: 2em !important; }`.
- Avant correction : « Gamma quarantaine » tronqué sur Modèles (`scrollWidth` 160 px pour 142 px
  visibles).
- Après correction : 21 vues sans débordement, aucun texte coupé, modale sans texte coupé ni
  débordement, 0 nom accessible manquant, 0 échec de contraste.
- Correction : nom de modèle et identifiant sans `truncate`, avec retour à la ligne (`break-words`,
  `break-all`).
- Essai supplémentaire 400 % + espacement : aucun débordement horizontal sur les pages et onglets
  testés ; seuls les titres d'en-tête avec ellipse volontaire sont coupés visuellement.

**Contraste des états dynamiques**

- Calcul sur les styles calculés rendus (couleurs, alpha, opacité, composition des fonds
  translucides ; seuils 4,5:1 pour le texte normal et 3:1 pour le grand texte) sur les 21 vues à
  100 %, à 400 % et avec espacement, plus : erreur de tâche Console, erreur de test Paramètres,
  erreur de formulaire de modale, toast d'erreur de synchronisation, états occupé et terminé de
  Console.
- Résultat : 0 échec sur les textes actifs, 0 échec sur les `placeholder`, ratio minimal mesuré
  7,18:1 (`#94a3b8` sur `#0d1422`, texte 11 px). Contour de focus observé : `#22d3ee`, trait
  plein, 2 px CSS (1,6 px calculé à DPR 1,25). Bordure de champ calculée : `rgb(91, 107, 132)`
  sur `#0d1422`.
- Contrôles désactivés (exemptés par WCAG 1.4.3) : opacité 0,4 ou 0,5, ratios mesurés 2,15:1
  (Comparaison 3D, Exécuter), 2,51:1 et 3,41–3,42:1 ; ils restent volontairement atténués.
- Limite : mesure sur les états et données ci-dessus, pas sur chaque état de survol ou de
  pressage ni par capture d'écran.

Tests ciblés finaux : `npx vitest run test/accessibility.test.ts test/ui-dynamic-responsive.test.ts --maxWorkers=1`
→ 37 tests réussis (19 + 18), code de sortie 0 ; `typecheck`, `typecheck:tests` et `build`
réussis.

### Vérification précédente du 19 décembre 2026 (Chrome headless)

Vérification du 19 décembre 2026 dans Chrome headless (1280×720), sur le build courant
`dist/manual-preview.html` avec un pont `window.nexus` simulé. Les appuis clavier sont envoyés
par le protocole CDP. Code de sortie 0, aucune erreur CDP.

- Ordre Tab depuis le corps : « Aller au contenu », puis la navigation principale.
- Lien d'évitement : Entrée donne le focus à `main#contenu` (`activeElement.id = "contenu"`),
  sans changer l'adresse.
- Navigation : Tab jusqu'à « Modèles » puis Entrée ouvre `#/modeles`.
- Modale « Ajouter un modèle » : focus initial sur « Fermer la fenêtre ». Maj+Tab depuis
  « Fermer » va sur « Ajouter » ; Tab depuis le dernier contrôle revient sur « Fermer » ; le
  cycle Tab reste dans la modale. Échap ferme la modale et rend le focus à « Ajouter un modèle ».
- Confirmation de suppression : Échap ferme et rend le focus à « Supprimer Alpha ». Pendant
  l'état « En cours… », le bouton est désactivé, le focus reste dans la modale (sur « Fermer »),
  Tab mène à « Annuler » et Maj+Tab revient à « Fermer » ; le scroll du corps reste bloqué
  (`overflow: hidden`). Après résolution, la modale se ferme, le scroll est restauré et le focus
  revient sur « Supprimer Alpha ».
- `ApprovalHost` : focus initial sur « Refuser ». Tab alterne « Refuser » et « Autoriser une
  fois ». Échap refuse la première demande (`Refusée par vous.`), affiche la suivante et remet
  le focus sur « Refuser ». Le second Échap refuse la dernière demande, ferme la modale, restaure
  le scroll et rend le focus à « Ajouter un modèle ».
- Petits écrans 390×780 : aucun débordement horizontal mesuré sur Console, Modèles, Paramètres,
  Agent et Chat. La barre latérale mesure 64 px et les libellés de navigation, le sous-titre et
  le badge GÉN sont masqués.
- Modales sur petits écrans : 358 px de large à 390×780 et 278 px à 320×640 ; le fond est
  défilable (`overflow-y: auto`, contenu de 675 px à 320×640).

Tests automatisés associés : `test/ui-dynamic-responsive.test.ts` contient 17 tests
(non-régressions clavier, états dynamiques, classes responsive et garde-fous de débordement).
La dernière couverture complète compte 504 tests réussis, 2 ignorés ; lignes 89,21 %,
instructions 87,02 %, fonctions 84,77 %, branches 80,13 % (détail dans `docs/TESTING.md`).
Les trois nouveaux panneaux Agent (Instincts, Évaluations et Revue) ont 3 contrôles
d'accessibilité dédiés dans `test/accessibility.test.ts` et 9 tests fonctionnels dans
`test/ui-ecc-panels.test.ts`. Ils sont aussi contrôlés dans Electron réel par
`npm run verify:agent-ui` : textes visibles, champs nommés, boutons accessibles et absence
d'erreur de rendu.
Les tests jsdom ne mesurent pas la mise en page réelle.

## Revue visuelle

Les 8 captures de `docs/screenshots/` ont été examinées : console, chat, paramètres, conditions,
confidentialité, évolution, journal et modèles. Le compte rendu est dans
`docs/REVUE_VISUELLE.md`.

## Limites

- L'audit automatisé vérifie la structure et les noms accessibles, pas le rendu réel ni le
  parcours clavier complet.
- La vérification clavier et arbre d'accessibilité du 20 décembre 2026 a été faite dans Electron
  réel avec les IPC réels et l'arbre Chromium (CDP), sans synthèse vocale d'un lecteur d'écran
  réel (NVDA, JAWS, Narrator, VoiceOver).
- Les tests jsdom (dont les 18 tests ciblés de `test/ui-dynamic-responsive.test.ts` et les
  19 tests de `test/accessibility.test.ts`) vérifient le DOM et les classes, pas la mise en page
  réelle.
- Les mesures petit écran portent sur cinq routes et deux tailles (390×780 et 320×640) ; le zoom
  400 % et l'espacement de texte portent sur 21 vues, une modale et un toast, avec les données
  temporaires de la sonde ; les autres données et états ne sont pas mesurés.
- Les contrastes des états dynamiques ont été mesurés sur les styles calculés, pas sur chaque
  état de survol ou de pressage ni par capture d'écran ; aucun lecteur d'écran réel avec synthèse
  vocale n'a été utilisé.
- L'audit WCAG 2.2 AA du 20 décembre 2026 est un audit structuré et automatisé, pas une
  certification : la totalité des 87 critères AA et un essai avec un lecteur d'écran réel restent
  à faire avant une conformité WCAG complète.
