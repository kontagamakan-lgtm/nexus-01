---
name: unslop-traitement
title: Traiter une interface sans créer un autre défaut
description: Méthode de traitement : cas lourd, léger ou sain, direction en cinq lignes, ordre des passes, échelle de correction, plancher d’accessibilité, dérogations et auto-contrôle en neuf points.
---
# Traitement

Lis cette fiche avant la première modification. Le diagnostic dit ce qui ne va
pas ; cette fiche dit comment corriger sans fabriquer un autre désordre.

## Combien changer

- **Lourd** : signes générés dans la couleur, la typographie, les icônes, la
  copie et la mise en page, ou note de parcours ou de vérité inférieure ou égale
  à 2. Applique le traitement complet : direction, puis toutes les passes.
- **Léger** : écran surtout conçu, avec quelques signes restants. Corrige
  seulement les constats. Garde la palette, la typographie, la mise en page et
  les visuels. Les idées plus grandes finissent en suggestions dans le rapport.
- **Sain** : dis-le clairement. Propose deux ou trois petites améliorations
  chiffrées et ne les applique que si l’utilisateur est d’accord. Ne change
  jamais un bon écran pour le seul plaisir de le rendre différent.

## Direction

Pour un cas lourd, écris cinq lignes courtes avant de toucher au code. Elles
viennent du produit et de ses utilisateurs, pas de la mode. Montre-les avec le
diagnostic et attends la réponse : changer de direction plus tard oblige à tout
refaire. Ne saute l’attente que si l’utilisateur a déjà demandé d’y aller.

- **Produit** : ce qu’il fait et pour qui, en une phrase simple.
- **Usage** : où et comment les gens l’utilisent (debout dans un train, au
  bureau toute la journée, les mains mouillées en cuisine, une fois par mois).
  Cela règle la densité, les tailles de cible et le contraste.
- **Caractère** : deux ou trois mots concrets, par exemple « exact, calme, un
  peu sec » ou « rapide, chaleureux, sonore ». « Propre », « moderne », « sobre »,
  « élégant » et « premium » sont interdits : ils décrivent tous les modèles.
- **Point lumineux** : un ou deux endroits où l’écran reçoit la couleur et le
  soin, choisis dans le contenu (la zone à surveiller, le graphique qui répond à
  la question, la photo du plat). Le reste reste discret.
- **Signature** : un petit détail que seul ce produit aurait, utilisé avec
  constance. Un seul, pas cinq.

Si le produit a une vraie marque, la direction s’appuie dessus. Pour un cas
léger, la direction est la marque existante : n’en écris pas une nouvelle. Si
l’utilisateur a choisi un style, le style fournit le caractère et les jetons, et
le produit fournit le reste ; voir `unslop-styles`.

## Ordre du travail

Avant la première modification, note les éléments à préserver : liens, champs,
gestionnaires, identifiants de test, routes et fichiers concernés. Après la
dernière, vérifie qu’aucun n’a disparu. Le dépôt amont utilisait un script
d’enregistrement ; ce pack ne l’embarque pas : fais cette vérification à la main
avec les outils existants.

1. Jetons : rôles de couleur, échelle typographique, espacement, rayon, élévation,
   mouvement.
2. Composants partagés : boutons, lignes de liste, cartes, en-têtes, états vides
   et d’erreur.
3. Écrans, dans l’ordre des constats : critiques, puis visibles, puis mineurs.
4. Points « À demander » seulement après la réponse de l’utilisateur.

Pour le travail visuel sur un écran, avance par passes et termine chaque passe
sur tout l’écran avant la suivante. L’espacement d’abord, car le rythme change
la lecture de tout le reste. La copie avant la typographie, car la longueur d’un
titre décide de sa taille. Le mouvement en dernier, car il doit s’ajuster à un
écran qui fonctionne déjà sans lui.

1. Espacement : une petite échelle, les éléments liés plus proches que les
   autres, les lignes du même type à la même hauteur.
2. Couleur : rôles sémantiques, un accent, de la couleur seulement là où elle a
   un sens.
3. Icônes : un seul jeu, une seule taille, une seule épaisseur, la couleur du
   texte ; les emoji et les icônes décoratives disparaissent.
4. Copie : les noms et verbes du produit, des erreurs avec une cause et une
   étape suivante, aucune promesse creuse, aucune affirmation inventée. Change
   le texte dans le fichier qui le porte (traduction, contenu géré, valeur par
   défaut), pas dans le composant rendu, et dis seulement ce que le code montre.
5. Typographie : styles de la plateforme ou une seule échelle, deux graisses,
   casse de phrase, chiffres tabulaires pour les nombres.
6. Mise en page : le contenu d’abord, une structure native, une seule action
   principale.
7. Détails : états, rayons imbriqués, focus, appui, vide, erreur, hors ligne.
8. Mouvement : ce qui explique un changement reste, ce qui boucle ou décore
   s’en va.

## Règles de la correction

- Retire avant d’ajouter. La plupart des écrans s’améliorent en perdant des
  conteneurs, des couleurs, des légendes et du texte.
- Quand une correction demande du code, prends le premier barreau de l’échelle
  qui marche : supprimer, utiliser l’élément de la plateforme, réutiliser un
  jeton existant, corriger la valeur, puis seulement ajouter un jeton ou une
  enveloppe. Une correction qui ajoute du code là où supprimer suffirait est un
  défaut en soi.
- Préfère l’annulation à une fenêtre de confirmation pour une action réversible.
  Une fenêtre qui garde une action annulable est un défaut ; un « Annuler »
  temporaire dans un message est la correction.
- Garde les contrôles, gestes et URL fréquemment utilisés là où les utilisateurs
  les attendent. Demande avant d’en déplacer, d’en retirer ou d’en changer le
  sens.
- Garde la logique métier, les flux de données et les mesures d’audience.
- Demande avant de changer la structure de navigation ou l’identité visuelle.
- Demande avant d’ajouter une dépendance. Utilise la plateforme et l’existant.
- N’invente jamais une métrique, une citation, un logo ou un témoignage. Demande
  si une affirmation est vraie ; sinon retire-la et cite-la dans le rapport.
- Marque le contenu d’exemple comme exemple au lieu de le peaufiner. Une donnée
  fictive doit être crédible, jamais « 123 456 » ou « [X] ».
- Limite la modification aux écrans convenus et au code partagé nécessaire.
- Utilise les briques de la plateforme avant les imitations : voir `unslop-ios`,
  `unslop-android`, `unslop-stacks` et `unslop-web`.

## Ne pas remplacer un défaut par un autre

Le traitement raté le plus courant transforme un écran violet à étincelles en
écran blanc, cartes à bordure grise, accent bleu, icône dans un carré teinté sur
chaque ligne et beaucoup de vide. C’est plus propre, mais c’est aussi le défaut
de tous les modèles. Lis la section 6 de `unslop-tells` avant de concevoir.

Un écran traité tire son caractère du produit, pas d’un style : le contenu
d’abord (ce que l’utilisateur vient chercher), puis la densité adaptée à l’usage,
des surfaces calmes et un accent réservé au point lumineux et aux actions. Si
le résultat pourrait appartenir à n’importe quel produit une fois le logo caché,
recommence.

## Le plancher

Tout écran modifié respecte ces points avant d’être déclaré terminé. Ils ne
plient pas.

- Cibles tactiles d’au moins 44 points sur iOS et 48 dp sur Android, marges
  comprises et zones d’appui élargies comme `hitSlop`. Sur le web, au moins 24
  par 24 pixels CSS, 44 pour les cibles tactiles principales.
- Contraste 4,5:1 pour le texte courant, 3:1 pour le grand texte et les icônes
  porteuses de sens, en clair et en sombre.
- Styles de texte de la plateforme ou échelle nommée. Le texte suit le réglage de
  taille ou le zoom du navigateur et rien n’est coupé à la taille maximale ni à
  200 %.
- Contenu et contrôles dégagés de l’encoche, de l’îlot, de la barre d’accueil,
  de la barre d’état et du clavier. Les fonds peuvent aller jusqu’au bord.
- Une seule action principale par écran, à portée de pouce sur un téléphone.
- Espacement issu d’une petite échelle. Les éléments liés sont plus proches que
  les éléments sans lien.
- Rôles de couleur sémantiques : fond, surface, texte, texte secondaire, accent,
  destructif. Le mode sombre est une vraie palette, pas une inversion.
- Navigation native : onglets pour trois à cinq destinations de même niveau,
  pile pour entrer dans un détail, feuille pour une tâche secondaire ; sur le
  web, vrais liens et bouton de retour qui fonctionne.
- Contrôles sans texte étiquetés pour les lecteurs d’écran. Ordre de focus
  logique et style de focus visible. Mouvement réduit respecté. La couleur n’est
  jamais le seul signal.
- États appuyé, survol quand un pointeur existe, focus, désactivé, chargement,
  vide, erreur et hors ligne pour tout ce que tu as touché.
- Sur un produit livré sur plusieurs plateformes, les habitudes de chaque
  plateforme. Partage la marque, pas chaque contrôle.

## Dérogations

Un signe peut rester quand il a une vraie raison : la marque, un besoin des
utilisateurs, une contrainte de plateforme. Note-le sous « Accepted » dans
`.unslop-anything/chart.md` avec la raison, et dans « Waived » dans le rapport.
Un signe gardé sans raison n’est pas une dérogation : c’est un constat.

## Auto-contrôle avant de rendre

Réponds à chaque point en une ligne dans le résumé du traitement.

1. **Cache le logo.** L’écran d’après pourrait-il appartenir à un autre produit ?
   Si oui, ce n’est pas fini.
2. **Test du voisin.** Un concurrent du même secteur obtiendrait-il exactement
   cet écran avec la même demande ? Si oui, change une décision et dis laquelle.
3. **Compte les conteneurs.** Le nombre de cartes, bordures et fonds teintés
   a-t-il baissé ?
4. **Compte les couleurs.** Chaque couleur de l’écran porte-t-elle un sens ?
5. **Trouve les points.** Chaque petit point coloré, badge et pastille : quel
   état montre-t-il, et un daltonien le comprendrait-il ?
6. **Trouve la tâche.** Le contrôle de la tâche principale est-il à la même
   place ou mieux, atteignable au pouce ou avec une tabulation ?
7. **Vérifie les références.** Les liens, champs, gestionnaires, routes et
   identifiants de test notés avant la modification sont-ils toujours là ?
   Explique tout élément accepté qui reste. Aucun détecteur n’est lancé.
8. **Regard neuf.** Qu’aurait dit une relecture fraîche, et qu’as-tu changé
   après elle ? Si tu n’as pas pu faire relire, dis-le.
9. **Dis ce que tu n’as pas vérifié**, performance comprise. Un contrôle non
   exécuté n’est pas un contrôle réussi.
