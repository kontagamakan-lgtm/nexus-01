# Revue visuelle des captures

Les 8 captures de `docs/screenshots/` ont été examinées :

| Capture | Écran | Constat |
| --- | --- | --- |
| `console.png` | Console | Hiérarchie claire, barre de saisie et résultats lisibles, contraste sombre homogène |
| `chat.png` | Chat | Fil lisible, bulles distinctes, actions accessibles |
| `parametres.png` | Paramètres | Sections nombreuses mais structurées, champs alignés |
| `conditions.png` | Conditions | Texte lisible, mise en page sobre |
| `confidentialite.png` | Confidentialité | Information claire sur les données locales |
| `evolution.png` | Évolution | Graphiques et journal lisibles |
| `journal.png` | Journal | Liste dense mais lisible, filtres visibles |
| `modeles.png` | Modèles | Cartes de modèles lisibles, actions visibles |

## Points corrigés

- Texte indicatif des champs (`placeholder`) trop peu contrasté : passé à `#8796b0` sur
  `#0d1422` (ratio 6,16, supérieur au minimum WCAG AA de 4,5).
- Le point de démarrage décoratif de `index.html` est masqué aux technologies d'assistance
  (`aria-hidden="true"`).

## Compte rendu de la vérification récente

Vérification du 19 décembre 2026 dans Chrome headless, sur `dist/manual-preview.html` avec un
pont `window.nexus` simulé. Les appuis clavier sont envoyés par le protocole CDP. Code de
sortie 0, aucune erreur CDP.

- 1280×720 : le lien d'évitement donne le focus à `main#contenu`. La navigation Tab ouvre
  « Modèles ». La modale « Ajouter un modèle » garde le focus initial sur « Fermer », piège le
  cycle Tab et Maj+Tab, puis Échap ferme et restaure le focus.
- Confirmation de suppression : en état « En cours… », le bouton est désactivé et le focus
  reste dans la modale. Tab et Maj+Tab ne sortent pas ; le scroll du corps reste bloqué. Échap
  puis résolution ferment la modale, restaurent le scroll et le focus.
- `ApprovalHost` : focus sur « Refuser », piège Tab, Échap refuse la première demande, passe à
  la suivante, puis ferme et restaure le focus sur le bouton d'origine.
- Petits écrans, 390×780 : aucun débordement horizontal mesuré sur Console, Modèles, Paramètres,
  Agent et Chat ; barre latérale à 64 px, libellés, sous-titre et badge GÉN masqués.
- Modale « Ajouter un modèle » : 358 px de large à 390×780, 278 px à 320×640, fond défilable
  (`overflow-y: auto`, 675 px de contenu à 320×640).
- Tests : 17 tests dans `test/ui-dynamic-responsive.test.ts` ; dernier passage complet :
  504 tests réussis, 2 ignorés ; couverture lignes 89,21 %, instructions 87,02 %, fonctions
  84,77 %, branches 80,13 %.
- Electron réel (`npm run verify:agent-ui`) : parcours des 12 onglets Agent, dont Instincts,
  Évaluations et Revue, avec audit valide et 27 artefacts scellés. Ces nouveaux panneaux sont
  vérifiés par leurs textes, leurs champs nommés et leurs actions, sans capture statique dédiée.

## Limites

La revue porte sur 8 captures statiques et sur des mesures ciblées dans Chrome headless avec un
pont `window.nexus` simulé. Elle ne remplace pas un contrôle visuel complet dans Electron réel
ni un test avec lecteur d'écran. Les tests jsdom ne mesurent pas la mise en page. Les mesures
petit écran ne couvrent que les routes et tailles citées ; la conformité WCAG complète n'est
pas évaluée.
