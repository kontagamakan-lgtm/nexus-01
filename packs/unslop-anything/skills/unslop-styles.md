---
name: unslop-styles
title: Appliquer un style prêt à l’emploi sans perdre la marque
description: Quatre systèmes prêts à l’emploi (Material You, iOS natif, monochrome, éditorial) : cadre, marque, jetons, composants, usages, interdits, dérogations et contrôles.
---
# Styles prêts à l’emploi

Un style est un système de design que l’utilisateur choisit par son nom. Il
règle les jetons et les composants. Il ne règle ni le contenu, ni la marque, ni
la plateforme.

| Style | Pour | Repères |
|---|---|---|
| `material-you` | Applications Android en Material 3 : couleur tonale issue de la marque, échelle typographique et formes Material, vrais composants Material. | Android ; sur le web seulement si le projet utilise déjà Material. |
| `ios-native` | Applications iPhone et iPad : HIG d’Apple, SF Pro et SF Symbols, couleurs sémantiques, listes regroupées encadrées, une teinte. | iOS et iPadOS uniquement ; jamais un site web ni Android. |
| `monochrome` | Outils utilisés toute la journée : noir, blanc et gris, un accent utile, typographie dense, filets fins au lieu de cartes. | Toutes plateformes, avec les contrôles natifs dessous. |
| `editorial` | Applications de lecture et sites de contenu : serif pour les titres, vraie échelle typographique, mesure confortable, presque pas d’interface. | Toutes plateformes ; pas un outil dense. |

## Noms

Associe ce que l’utilisateur tape à un style avant tout le reste. Espaces,
casse et tirets n’ont pas d’importance.

- `material-you` : materialyou, material, m3, material 3.
- `ios-native` : ios, hig, cupertino, apple.
- `monochrome` : mono, noir et blanc, black and white, vercel.
- `editorial` : serif, magazine, lecture, reading.

Un nom inconnu, ou `style` sans nom : affiche le tableau et demande lequel.
Ne devine pas.

## Comment appliquer un style

`style <nom> [écrans]` est un `treat` dont la direction inclut le style. Fais
toutes les étapes de `treat`, avec ces changements :

1. **Fiche de contexte.** Si la fiche nomme déjà un style pour cette plateforme
   et que c’est un autre, dis-le et demande avant de le remplacer.
2. **Plateforme.** Vérifie la compatibilité du style avec les plateformes du
   périmètre avant de planifier.
3. **Direction.** Écris les cinq lignes de `unslop-traitement`. Produit, Usage,
   Point lumineux et Signature viennent toujours du produit. Caractère vient du
   style et de la marque ensemble. Sous les cinq lignes, liste les jetons que le
   style va changer et les fichiers concernés. Attends la réponse de
   l’utilisateur, comme pour tout cas lourd.
4. **Code.** Les jetons d’abord, car un style est surtout fait de jetons : rôles
   de couleur, échelle typographique, rayon, élévation, espacement. Puis les
   composants partagés. Puis les écrans du périmètre. Changer un jeton change
   tous les écrans qui l’utilisent : dis-le dans la direction et liste les écrans
   hors périmètre dont l’aspect changera.
5. **Fiche.** Note `Style:` dans la section Marque de la fiche et les dérogations
   du style sous `Accepted`, avec la date. Si la fiche n’existe pas, propose de
   la créer avec ce que tu sais déjà (pile, plateformes, marque, style et
   dérogations) et laisse le reste pour `/unslop-chart`. Demande l’accord avant
   d’écrire.

Le tri de `unslop-traitement` reste valable, mais un style est un changement
demandé par l’utilisateur : un écran sain reçoit quand même le style. Les
constats de friction et de vérité restent corrigés d’abord. Un style ne cache
jamais un parcours cassé derrière une nouvelle apparence.

## La marque reste

Un style met le système autour de la marque. Il ne la remplace jamais.

- La couleur de marque reste l’accent, ou la graine dont le style construit sa
  palette.
- Le logo, la police de marque pour les moments d’affichage et tout ce qui est
  sous `Keep` dans la fiche restent.
- Si la couleur de marque échoue au contraste dans un rôle, garde la teinte et
  ajuste seulement la luminosité pour ce rôle. Dis quel rôle a changé.
- Remplacer la couleur ou la police de marque demande des mots explicites de
  l’utilisateur. Note-le dans la fiche.
- Sans couleur de marque et sans fiche : demande-la. Ne l’invente pas et
  n’utilise pas les valeurs d’exemple du style dans une application livrée.

## Plateformes

- `material-you` est pour Android. `ios-native` est pour iOS et iPadOS. Chacun
  est le système de sa plateforme : ni l’un ni l’autre ne va sur l’autre. Sur une
  application multiplateforme, applique le style à sa plateforme et demande si
  l’autre reçoit son propre style ou garde le sien. Si l’utilisateur veut un seul
  aspect partout, note-le sous `Accepted`, mais garde la navigation, le retour et
  les contrôles système de chaque plateforme.
- Sur le web, `material-you` s’applique aux jetons et composants là où le projet
  utilise déjà Material, et aux jetons seuls sinon. `ios-native` ne s’applique
  pas à un site web : dis-le et propose `monochrome` ou `editorial`. Ionic et
  Capacitor utilisent le mode iOS sur iOS et le mode Material sur Android.
  Angular Native suit la ligne React Native à travers les composants Angular du
  projet ; NativeScript Angular suit la plateforme native.
- `monochrome` et `editorial` marchent sur toutes les plateformes, avec les
  contrôles et la navigation natifs dessous.

## Ce qu’un style ne peut pas faire

- Annuler le plancher de `unslop-traitement`. Cibles, contraste, mise à
  l’échelle du texte, focus et états tiennent dans tous les styles.
- Déplacer, retirer ou redéfinir un contrôle fréquent, ou changer la navigation
  sans demander.
- Ajouter une dépendance ou une police sans demander. Utilise la typographie de
  la plateforme et les composants et thèmes du projet.
- Réussir l’auto-contrôle à lui seul. Cache le logo : un écran stylé doit encore
  ressembler à ce produit par son contenu, ses noms, son point lumineux et sa
  signature. Deux applications dans le même style doivent différer en tout sauf
  le système.

## material-you

- **Marque** : la couleur de marque est la graine ; le schéma en dérive, donc
  `primary` reste reconnaissable en clair et en sombre. La couleur dynamique
  (fond d’écran, Android 12 et plus) remplace la marque partout : demande
  d’abord. Si l’utilisateur accepte, garde la marque sur le logo et la signature,
  et le schéma issu de la graine comme repli. Une police de marque peut porter
  les rôles d’affichage et de titre ; le corps, les titres et libellés restent
  sur la police de la plateforme.
- **Jetons** : rôles Material (`primary`, `onPrimary`, `surface`,
  `surfaceContainer`, `outline`, `error`), échelle typographique Material, formes
  Material, élévation tonale plutôt qu’ombres, espacement par pas de 4.
- **Composants** : `NavigationBar`, `TopAppBar`, lignes `ListItem` sur la
  surface avec séparateurs seulement entre groupes, un seul bouton plein par
  écran pour l’action principale, boutons tonaux, contours ou texte pour le
  reste, Material Symbols dans un seul style, messages avec « Annuler » quand
  l’action est annulable, transitions de conteneur, axe partagé et fondu.
- **À éviter** : une carte par ligne, `primary` en fond de grandes zones,
  mélanger élévation par ombre et par ton sur un même composant, garder
  `Purple40`/`Purple80` ou la graine violette par défaut, les interrupteurs,
  feuilles d’actions ou chevrons iOS, plusieurs boutons flottants.
- **Dérogations** : la palette à un seul accent si c’est la marque, consignée
  dans la fiche.
- **Contrôles** : clair et sombre, couleur dynamique activée et désactivée,
  échelle de police 2.0 ; cherche les valeurs hexadécimales et `Color(0x` hors
  du thème ; retour prédictif sur Android 14 ou plus.

## ios-native

- **Marque** : la couleur de marque est la teinte (couleur d’accent). Si elle
  échoue à 4,5:1 sur le fond système en clair ou en sombre, prévois une
  apparence distincte pour chaque mode, même teinte. Une police de marque peut
  porter les grands titres et les moments d’affichage, mise à l’échelle avec
  Dynamic Type. Le corps, les libellés et les contrôles restent sur SF Pro.
- **Jetons** : couleurs sémantiques (`label`, `secondaryLabel`,
  `systemBackground`, `separator`, teinte), styles de texte SF Pro, matériaux
  derrière les barres et feuilles, rayons continus de la plateforme.
- **Composants** : `Toggle`, `Picker`, contrôle segmenté, `Stepper`, menu, menus
  contextuels, actions par balayage, dialogues de confirmation ; SF Symbols à la
  graisse du style de texte ; listes regroupées encadrées pour les réglages ;
  feuilles avec hauteurs partielles ; grands titres en haut, titres en ligne plus
  bas dans la pile ; retour par balayage depuis le bord.
- **À éviter** : barre d’onglets, bouton de retour ou interrupteur dessinés à la
  main ; verre ou flou sur le contenu ; carte derrière chaque ligne ; teinte sur
  les titres ou des icônes décoratives ; jeu d’icônes web ou Material Symbols ;
  tailles de texte fixes.
- **Dérogations** : le verre uniquement sur les barres système, consigné.
- **Contrôles** : clair, sombre, contraste renforcé et plus grand texte
  d’accessibilité sur un iPhone de taille SE ; iPad en vue partagée si ciblé ;
  retour par balayage sur chaque écran poussé ; VoiceOver sur les écrans modifiés.

## monochrome

- **Marque** : la couleur de marque est le seul accent. Elle va sur l’action
  principale, l’état sélectionné, le focus et les liens. Nulle part ailleurs. Une
  police de marque reste ; sans elle, prends celle de la plateforme. Geist ou
  Inter seulement si le projet les embarque déjà ou si l’utilisateur les demande.
  Une marque dont l’identité est plusieurs couleurs n’entre pas dans ce style :
  dis-le et propose `editorial` ou un traitement clair.
- **Jetons** : neutres noir, blanc et gris ; couleurs d’état seulement pour un
  sens ; sur le web, texte courant 14 pixels, secondaire 13, champs 16 sur
  tactile, titres de page 20 à 24, lignes de 36 à 40 pixels de haut ; sur mobile,
  styles de la plateforme un cran plus denses si elle le permet, cibles toujours
  à 44 points et 48 dp.
- **Composants** : filets fins et espacement pour grouper, pas une boîte par
  groupe ; en-têtes de section en casse de phrase, semi-gras, couleur du texte ;
  chiffres alignés à droite ou sur la décimale ; état écrit en mots à côté de la
  couleur ; raccourcis clavier indiqués en police à chasse fixe sur le web ; un
  seul point lumineux reçoit l’accent.
- **À éviter** : carte arrondie à bordure grise et ombre douce pour chaque
  groupe ; texte gris atténué sous chaque titre ; badge ou point sur chaque
  ligne ; petites capitales espacées pour les titres de section ; accent
  décoratif ; mode sombre obtenu en inversant les gris.
- **Dérogations** : la palette à un accent (la marque) et une police Geist ou
  Inter choisie par l’utilisateur. Note-les dans la fiche avec la date.
- **Contrôles** : chaque pixel non gris est l’accent, un état ou le contenu
  lui-même ; moins de conteneurs qu’avant ; clair et sombre, zoom 200 % sur le
  web, plus grand texte sur mobile, rien de coupé ; cache le logo : si l’écran
  pouvait être n’importe quel tableau de bord, remonte le contenu du produit et
  agrandis le point lumineux.

## editorial

- **Marque** : la couleur de marque est l’accent (liens, action principale, point
  lumineux) ; le texte courant et les titres restent dans la couleur du texte.
  Une serif de marque porte les titres ; sans elle, utilise la serif de la
  plateforme (New York chez Apple, serif du système sur Android, pile serif du
  système sur le web). Une police web demande l’accord de l’utilisateur. Le
  texte courant peut rester en sans de plateforme ; choisis-en une et garde-la.
- **Jetons** : sur le web, corps de 18 à 20 pixels, mesure d’environ 60 à 75
  caractères (largeur maximale de 65 caractères environ sur la colonne de texte),
  titres avec `clamp()` pour suivre la fenêtre, `text-wrap: balance` sur les
  titres et `pretty` sur les paragraphes ; sur mobile, Dynamic Type et `sp`, corps
  pour le texte, grands titres en serif pour les titres.
- **Composants** : une liste d’articles reste une liste (titre, une ligne, date) ;
  vignettes seulement quand l’image aide à choisir ; signatures, dates, temps de
  lecture et sources en texte secondaire simple, casse de phrase ; images avec
  légende ; citations seulement si elles citent une personne réelle, avec
  attribution ; sommaire en vraie liste de liens.
- **À éviter** : articles dans des cartes à ombre ; petites capitales espacées
  au-dessus de chaque titre ; texte sur toute la largeur d’un écran d’ordinateur
  ou sous 16 pixels ; lettrines, ornements ou faux papier ; citations,
  signatures ou nombres de lectures inventés ; sections en fondu au défilement.
- **Dérogations** : une police serif web à la place de la police système, avec
  l’accord de l’utilisateur.
- **Contrôles** : mesure en caractères à 1280 et 1920 pixels de large ; zoom
  200 % sur le web et plus grand texte sur mobile : les titres reviennent à la
  ligne, rien n’est coupé ; clair et sombre, avec la serif chargée et bloquée
  (la pile de repli doit rester lisible) ; pas de petites capitales espacées, de
  citations inventées ni de mouvement imposé.

## Ajouter un style

Un style suit le format des quatre ci-dessus, avec les sections : publics,
marque, jetons, composants, à faire, à éviter, dérogations, contrôles. Les jetons
sont des valeurs ou des rôles nommés de la plateforme, pas des adjectifs. Chaque
affirmation sur une API ou un guide de plateforme doit être vérifiable dans la
documentation de la plateforme. Ajoute le style au tableau et à la liste des
noms de cette fiche, puis mets à jour le manifeste.
