---
name: unslop-style
description: Appliquer un style anti-slop prêt à l’emploi (material-you, ios-native, monochrome ou editorial) en gardant la marque.
---
# Commande /unslop-style

Demande à traiter : {{prompt}}

## Déroulé

1. Repère dans la demande un nom de style ou un alias : `material-you`
   (material, m3, material 3), `ios-native` (ios, hig, cupertino, apple),
   `monochrome` (mono, noir et blanc, black and white, vercel) ou `editorial`
   (serif, magazine, lecture, reading).
2. S’il n’y a pas de nom, ou si le nom est inconnu, affiche le tableau des
   quatre styles de `unslop-styles` et demande lequel appliquer. Arrête-toi là.
3. Lis avec `skill_read` les compétences `unslop-anything`, `unslop-tells`,
   `unslop-traitement`, `unslop-styles`, `unslop-rapport` et la compétence de
   plateforme utile (`unslop-ios`, `unslop-android`, `unslop-web`,
   `unslop-stacks`).
4. Vérifie la compatibilité du style avec la plateforme du périmètre. Rappelle
   qu’`ios-native` ne s’applique pas à un site web ni à Android, que
   `material-you` vise Android ou un projet web déjà Material, et que
   `monochrome` et `editorial` marchent partout avec les contrôles natifs.
5. Applique `unslop-anything` et `unslop-traitement` avec le style demandé :
   diagnostic, direction en cinq lignes incluant le style, puis accord avant
   modification. La marque, le logo et la police de marque restent. Un style ne
   masque jamais un parcours cassé et ne contourne pas le plancher.
6. Modifie d’abord les jetons, puis les composants partagés, puis les écrans du
   périmètre, avec les outils existants et leurs confirmations. Dis quels écrans
   hors périmètre changent à cause d’un jeton. N’ajoute ni police ni dépendance
   sans accord.
7. Rends le rapport avant/après, la nouvelle note et les textes réécrits. Dis ce
   qui n’a pas été vérifié.
8. Propose de noter `Style:` et les dérogations dans la fiche
   `.unslop-anything/chart.md` ; n’écris rien sans accord et ne touche jamais aux
   fichiers de l’auto-évolution.

## Cadre

- Aucun script, aucun détecteur automatique, aucun nouvel outil.
- Droits et confirmations de NEXUS-01 inchangés.
