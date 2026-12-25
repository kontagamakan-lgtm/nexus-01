---
name: unslop-rapport
title: Rédiger le rapport et noter les dimensions
description: Format du rapport anti-slop : sévérité, signes critiques immédiats, preuves avec fichier et ligne, notation sur 24, verdict, suivi des visites et comparaison avant/après.
---
# Le rapport

## Sévérité

- **Critique** : une personne ne peut pas finir une tâche, reçoit une mauvaise
  information, ou ne peut pas lire ni atteindre un contrôle principal.
- **Visible** : une tâche est plus lente ou plus confuse, ou l’écran semble
  clairement généré.
- **Mineur** : finition qui ne change pas la tâche.
- **À demander** : correction qui changerait la navigation, l’identité visuelle,
  la monétisation ou un contrôle souvent utilisé.

Garde la rubrique « Mineur » courte. Une longue traîne de finitions enterre les
constats importants. S’il y en a plus de huit, liste les huit premiers et donne
le nombre restant.

## Critiques immédiats

Ces points sont critiques dès qu’on les voit, quelle que soit la grille de
lecture. Un seul suffit pour un verdict « pas prêt ».

- Contrôle sans nom accessible ou sans indicateur de focus visible.
- Contrôle atteignable à la souris mais pas au clavier, ou action clavier sans
  résultat visible.
- Contenu coupé à 320 pixels de large, à 200 % de zoom ou au plus grand texte,
  ou barre fixe qui masque le champ actif.
- Sens porté par la couleur seule.
- Action destructrice sans annulation ni confirmation.
- Erreur sans moyen de récupérer, ou valeur tronquée sans moyen de lire le tout.
- Requête en échec affichée comme un état vide, ou formulaire qui annonce un
  succès alors que rien n’a été envoyé.

## Preuves

Chaque constat cite `fichier:ligne` et dit ce que fait le code maintenant. Une
revue faite à partir du code seul ne permet pas d’affirmer l’apparence d’un
écran : écris « non vérifié » au lieu d’un constat. Cite la sortie d’outil telle
qu’elle est imprimée et compte un contrôle sauté comme non exécuté, jamais comme
réussi. Quand une même cause apparaît à plusieurs endroits, rapporte-la une fois
avec le nombre d’occurrences.

## Notes

Note chaque dimension de 0 à 4 selon ce que tu as vu. Une note demande une
raison : le pire constat de la dimension, ou ce qui mérite le 4.

- **Parcours** : les gens peuvent-ils faire ce qu’ils sont venus faire, vite,
  avec les contrôles au bon endroit et rien dans le chemin ? 0 : tâche principale
  bloquée ou interrompue. 4 : tâche directe, accessible au pouce, sans
  interruption.
- **Vérité** : libellés, nombres et états disent-ils la vérité ? 0 : erreurs
  affichées comme du vide, données inventées. 4 : chaque nombre et chaque état
  est réel et étiqueté.
- **Adéquation native** : navigation, gestes, contrôles et zones sûres comme la
  plateforme l’attend. Sur le web : vrais boutons et liens, URL et retour qui
  marchent, focus, zoom, contrôles de formulaire natifs. 0 : site web dans un
  téléphone, ou page web qui casse le web. 4 : une personne habituée fait
  confiance à chaque écran.
- **États et saisie** : chargement, vide, erreur, hors ligne, appui, clavier.
  0 : seul le chemin normal existe. 4 : chaque état est conçu et atteignable.
- **Accès** : cibles, contraste, mise à l’échelle du texte, libellés et ordre
  pour lecteur d’écran. 0 : inutilisable au lecteur d’écran ou au grand texte.
  4 : étiqueté, ordonné, s’adapte proprement.
- **Spécificité** : est-ce que cela ressemble à ce produit, pas à un modèle
  ancien ou nouveau ? 0 : pourrait être n’importe quelle application, signes
  générés partout. 4 : construit à partir du contenu et de la voix du produit.

Total sur 24 :

- **21 à 24 : sortie** (Discharged). Finitions mineures.
- **16 à 20 : ambulatoire** (Outpatient). Traiter les dimensions faibles.
- **11 à 15 : admis** (Admitted). Travail important.
- **0 à 10 : soins intensifs** (Intensive care). Commencer par les critiques et
  le parcours.

La performance n’est pas notée. Elle a sa propre ligne, voir
`unslop-performance`. Pour une revue faite à partir du code seul, marque
« Adéquation native », « États et saisie » et « Accès » comme estimées avec un
`~` devant la note.

## Format

- Titre : diagnostic anti-slop.
- `Verdict:` une phrase sèche et précise.
- `Pile:` pile et plateformes.
- `Relu:` écrans, tâches principales, et si la revue vient d’une application en
  marche ou du code seul.
- `Note:` total sur 24 et bande, puis chaque dimension.
- `Performance:` « Non profilée. » et les pistes statiques, ou ce qui a été
  profilé, comment et avec quels nombres.
- Rubriques en liste à puces : `Critique`, `Visible`, `Mineur`, `À demander`,
  `Waived` (dérogations gardées et leur raison), `Worth keeping` (ce qui marche
  déjà et doit survivre), `Non vérifié` (toujours présente).
- Chaque ligne d’un constat suit ce modèle : `fichier:ligne` ce qui ne va pas et
  qui cela gêne, puis la correction précise.

Laisse de côté les rubriques vides, sauf « Non vérifié ». Un `scan` n’est pas
noté : retire la ligne `Note:`. Si l’écran est sain, le verdict le dit et le
rapport est court. Un rapport qui invente des problèmes pour remplir ses
rubriques est un défaut en soi.

## La phrase de verdict

Une phrase, sèche, précise pour ce produit. Elle nomme le pire problème, pas le
plus drôle. Elle n’est jamais cruelle envers la personne et jamais une critique
sur l’usage de l’IA ; le patient est l’écran.

Bon exemple : « Le bouton de commande a bougé, la liste saccade et le tableau de
bord affiche des chiffres que personne n’a mesurés. »

Mauvais exemple : « Du slop classique. » C’est générique, exactement le défaut
que l’on soigne.

## Après un traitement

Liste ce qui a changé par écran. Prends des captures avant et après du même
écran, avec les mêmes données, le même appareil et la même apparence, quand
c’est possible. Puis fais l’auto-contrôle de `unslop-traitement` et donne la
nouvelle note.

Termine par la liste des textes réécrits : chaque chaîne changée ou écrite,
ancienne et nouvelle, avec le fichier où elle vit et le signe qu’elle corrige.
C’est là qu’une correction a le plus de chances de faire dire au produit ce
qu’il n’a jamais dit ; fais-la lire en premier. Omets la liste si aucun texte
n’a changé.

Format d’une ligne : `fichier:ligne` « ancien » devient « nouveau », suivi du
signe ou de la règle corrigée.

## Enregistrer la visite

Le rapport se propose au chemin
`.unslop-anything/visits/<AAAA-MM-JJ-HHmm>-<perimetre>.md`, avec l’heure locale
au format 24 heures et un nom court d’écrans (« accueil », « tunnel-commande »).
Si ce fichier existe déjà, ajoute `-2`, `-3`, etc. avant `.md` ; n’écrase jamais
une visite. Ne l’enregistre pas si la fiche de contexte dit `Visites: off`.
Demande l’accord de l’utilisateur avant toute écriture et n’utilise que les
outils existants avec leurs confirmations. N’écris jamais dans les fichiers de
l’auto-évolution.

`follow-up` retrouve la dernière visite d’un périmètre en lisant les noms, pas
en triant le texte : le tiret se trie avant le point. Un nom de visite se
compose de l’horodatage de 15 caractères, d’un tiret, du périmètre et d’un
compteur éventuel (`-2`). Le périmètre doit correspondre exactement : `accueil`
ne correspond pas à `mon-accueil`. Prends l’horodatage le plus récent. À
horodatage égal, prends le fichier modifié le plus récemment, pas le compteur le
plus élevé. Sans périmètre nommé, prends la visite la plus récente, tous
périmètres confondus. Ne termine pas un nom de périmètre par un chiffre, car il
serait lu comme un compteur.

Ajoute ensuite une ligne par dimension : `Parcours 2 -> 3`.
