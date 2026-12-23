---
name: unslop-tells
title: Signes d’une interface générée (tells)
description: Catalogue français des signes à vérifier, classés comme les plaintes des utilisateurs : friction, mensonges, site web dans un téléphone, états et saisie, anciens et nouveaux défauts, textes et performances.
---
# Les signes à vérifier

Ce catalogue se lit dans l’ordre des plaintes réelles des utilisateurs, pas dans
l’ordre de ce qui saute aux yeux. Chaque signe dit quoi regarder. Une piste
trouvée dans le code n’est pas un constat : ouvre le fichier, vérifie le contexte
et cite `fichier:ligne` avant de la rapporter.

## 1. Friction utilisateur

- Contrôles souvent utilisés déplacés, retirés ou enterrés dans les réglages.
- Geste familier qui reçoit un autre sens.
- Tâches principales rallongées ou cachées à plusieurs écrans.
- Fonction d’IA qui intercepte une tâche ou prend la meilleure place sans
  pouvoir être fermée.
- Publicités, promotions, demandes de note et fenêtres qui coupent une tâche.
- Icônes de vente ou d’action destructrice à côté d’une cible de clic courante.
- Actions courantes hors de portée du pouce.
- Contrôles qui semblent fonctionner mais ne font rien, répondent tard ou
  déclenchent le mauvais élément.
- Actions clés coupées, superposées ou inatteignables selon la taille d’écran.
- États lu, non lu, sélectionné ou actif difficiles à distinguer, surtout en
  mode sombre.
- Écran mangé par les marges ou les barres d’interface.

## 2. Vérité

- Échec de chargement affiché comme une liste vide (« Aucune commande » alors
  que la requête a échoué).
- Totaux calculés sur une seule page de résultats.
- Listes « récentes » qui ne le sont pas, données « en direct » qui viennent
  d’un cache.
- Boutons qui mènent ailleurs que ce qu’annonce leur libellé.
- Tuiles de chiffres inventés ou laissés en exemple. Un vrai chiffre dans une
  tuile n’est pas un défaut.
- Preuves sociales et promesses de vitesse que personne n’a fournies :
  « Plus de 10 000 équipes nous font confiance », « 10 fois plus rapide ».
- Personnes et contenus d’exemple laissés en place : avatars aléatoires,
  « Jean Dupont », « Société Exemple », « 123 456 ».
- Promesse de confidentialité contredite par le code, par exemple « aucun
  suivi » à côté d’un outil publicitaire.
- Logos faux ou approximatifs.

## 3. Site web dans un téléphone (applications natives)

- Menu hamburger à la place des onglets pour les rares destinations principales.
- Bannière marketing, grille de fonctions ou pied de page de site dans
  l’application.
- Fil d’Ariane à l’intérieur de l’application.
- Tableaux larges ou contrôles qui n’existent qu’au survol.
- Boutons de retour ou barres de navigation fabriqués à la main qui perdent les
  gestes natifs. Juge une barre personnalisée sur la hiérarchie, les libellés et
  les états, pas sur son caractère personnalisé.
- Fenêtres centrées pour des tâches qui devraient être une feuille ou un écran
  poussé.
- Petits liens texte comme seul moyen d’agir.
- Longs formulaires sur un seul écran, sans ordre logique ni type de clavier.

## 4. Interaction et états

- Aucun état d’appui sur les éléments tactiles.
- Seul le chemin normal existe : chargement, vide, erreur et hors ligne absents.
- Sablier pour tout, même quand la forme du contenu est connue.
- Clavier qui masque le champ actif, mauvais type de clavier, aucune action de
  validation, aucun moyen simple de fermer.
- Contenu sous l’encoche, la barre d’accueil ou les barres système.
- Geste de retour arrière cassé.
- Longues listes sans actualisation quand la fraîcheur compte, ou sans
  virtualisation.
- Tous les éléments qui apparaissent en fondu et glissement au montage, ou
  animation qui bloque la saisie.
- Mouvement par habitude : transition sur toutes les propriétés, cartes qui
  grossissent au survol, points et badges qui pulsent sans fin.
- Largeur, hauteur, position ou espacement animés, ce qui reconstruit la page à
  chaque image.
- Chiffres qui comptent depuis zéro au chargement ; un chiffre qui passe de son
  ancienne à sa nouvelle valeur pendant qu’on le regarde est acceptable.
- Retours haptiques partout, ou aucun sur les moments qui méritent confirmation.
- Hauteurs fixes ou tailles de texte fixes qui coupent le contenu quand
  l’utilisateur agrandit le texte.

## 5. Aspect généré : l’ancien défaut

- Dégradés violets, indigo ou bleu-vers-rose sur les bannières, boutons ou fonds.
- Couleur du modèle laissée comme thème : `Colors.deepPurple`, `Purple40`.
- Indigo ou violet Tailwind (`#4f46e5`, `#7c3aed`, `bg-indigo-600`) comme accent
  par défaut. Si c’est vraiment la marque, note-le dans la fiche.
- Texte en dégradé, ombres lumineuses, formes décoratives floues, verre partout.
- Icônes étincelles ou emoji utilisés comme icônes.
- Icônes génériques Lucide (`Zap`, `Rocket`, `Shield`, `TrendingUp`) à la taille
  par défaut pour représenter « une fonction ».
- Cartes dans des cartes.
- Badges en pastille pour tout ce qui n’est pas un état, badges « Nouveau » ou
  « Bêta » écrits en dur sans moyen de les éteindre.
- Textes comme « Libérez votre potentiel » (voir la section 7).

## 6. Aspect généré : le nouveau défaut

- Tout est blanc ou presque, chaque groupe est une carte arrondie avec une
  bordure grise d’un pixel, une ombre douce et le même rayon partout.
- Un seul accent bleu ou noir, sans autre couleur porteuse de sens.
- Icône dans un carré teinté au début de chaque ligne.
- Bande colorée épaisse sur un côté d’une carte ou d’un panneau. Une citation,
  une cellule, un anneau de focus, l’élément courant d’un menu, une alerte ou un
  message ne sont pas ce défaut.
- Numérotation « 01 », « 02 », « 03 » sur des cartes qui ne sont pas des étapes.
- Rangée de trois chiffres en haut de chaque écran principal.
- Une seule police et une seule graisse pour tout faire, ou une police web qui
  remplace la police système sans raison de marque, le plus souvent Inter.
- Graisse 900 sur les titres et libellés d’application.
- Espacement identique partout, ou valeurs choisies à l’œil hors grille
  (`mt-[13px]`, `gap-[7px]`).
- Rayons et graisses choisis un par un (9, 10, 11, 12, 14 pixels ; 550, 650,
  750) au lieu de quelques paliers.
- Texte centré là où une liste alignée à gauche se lirait plus vite.
- Texte gris peu contrasté sur fond teinté.
- Légendes, annotations et encadrés qui n’ajoutent rien.
- Boutons en double qui font la même chose.

Le test de cette section : cache le logo et le nom. Cet écran pourrait-il
appartenir aussi bien à une banque, à une application de sport et à une liste de
tâches ? Alors c’est le défaut, même s’il paraît propre.

## 7. Textes

- « Libérez votre potentiel », « fluide », « sans effort », « boostez »,
  « tout en un », « révolutionnez ».
- « Bon retour ! » qui occupe la meilleure place.
- « Oups ! Une erreur s’est produite » sans cause ni étape suivante.
- Sous-titre qui répète le titre.
- Points d’exclamation comme personnalité.
- Boutons vagues comme « Valider » au lieu d’un verbe qui dit ce qui se passe.
- Texte qui raconte l’interface : « Cliquez sur le bouton ci-dessous », « Ce
  graphique montre… ».
- Rassurance sous chaque bouton : « Sans carte bancaire », « Annulable à tout
  moment », « Sans spam ».
- Slogans en phrases d’un mot : « Planifiez. Suivez. Livrez. »
- Tirets cadratins qui relient des phrases courtes là où un point ou une
  virgule suffirait. Un tiret seul pour une valeur vide reste acceptable.

## 8. Performance

Ces points se soupçonnent dans le code. Ils ne se mesurent pas sans profilage.
Voir `unslop-performance`.

- Listes qui rendent toutes les lignes d’un coup.
- Travail lourd au lancement, sur le fil principal, au défilement ou à la
  saisie.
- Images pleine taille décodées pour des vignettes.
- Lenteur au défilement, à la saisie ou au changement d’onglet : elle demande
  une mesure sur un appareil réel.

## Utilisation

Une piste est une piste. Un signe absent du code n’est pas une preuve
d’absence : les sections 1, 2 et 6 demandent surtout du jugement et des
captures. Si une règle du dépôt amont ne s’applique pas ici, ne l’invente pas et
ne la cite pas comme un contrôle exécuté.
