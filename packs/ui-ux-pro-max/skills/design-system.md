---
name: design-system
title: Système de tokens et composants
description: Concevoir des tokens à trois couches (primitive, sémantique, composant), des specs de composants et un handoff propre. Sans slides, CDN ni script.
tags: design, design-system, tokens, composants, handoff
related: ui-ux-pro-max, ui-styling, brand
---

# Système de tokens et composants

## Rôle

Construire un socle de design réutilisable : primitives, tokens sémantiques, tokens de composants, spécifications de composants et handoff. Cette partie reprend le volet tokens du skill `design-system` source. Sont exclus : slides, Pexels/Unsplash, Chart.js par CDN et scripts de validation ou de synchronisation.

## Principe des trois couches

1. **Primitive** : valeurs brutes, neutres et stables (palette 50 à 950, échelle d’espacement, tailles, rayons, durées).
2. **Sémantique** : intention d’usage (fond, texte, bordure, primaire, alerte, focus). C’est la seule couche que les composants devraient lire en priorité.
3. **Composant** : décision propre à un composant (fond du bouton primaire, hauteur d’un champ, ombre d’une carte).

Une valeur primitive ne doit pas apparaître directement dans un composant. Un changement de thème remappe la couche sémantique, pas les composants.

## 1. Primitives

- **Couleur** : construire des rampes de 50 à 950 pour les neutres et les couleurs de marque ; prévoir succès, avertissement, erreur, information.
- **Espacement** : base 4 px, échelle 0, 1 (4 px), 2 (8 px), 3 (12 px), 4 (16 px), 6 (24 px), 8 (32 px), 12 (48 px), 16 (64 px).
- **Rayons** : aucun, petit (4 px), moyen (8 px), grand (12 px), pilule.
- **Ombres** : 2 ou 3 niveaux maximum, définis en tokens.
- **Mouvement** : durées 120, 180, 240 et 320 ms ; une ou deux courbes stables.
- **Points de rupture** : définir selon le projet ; ne pas multiplier les seuils.
- **Z-index** : échelle nommée (base, contenu, navigation, superpositions, notifications).

## 2. Tokens sémantiques

Rôles minimaux à couvrir en clair et en sombre :

| Rôle | Usage | Vérification |
| --- | --- | --- |
| `background` / `foreground` | Fond de page et texte principal. | Contraste texte/fond. |
| `surface` / `surface-foreground` | Cartes, panneaux, dialogues. | Contraste local et lisibilité. |
| `muted` / `muted-foreground` | Zones secondaires et texte d’aide. | Contraste du texte atténué maintenu. |
| `border` / `input` | Bordures et contours de champs. | Contraste des contrôles. |
| `primary` / `on-primary` | Action principale. | Contraste texte et état désactivé distinct. |
| `secondary` / `on-secondary` | Action secondaire. | Ne pas concurrencer le primaire. |
| `accent` / `on-accent` | Mise en avant limitée. | Usage rare et cohérent. |
| `danger` / `on-danger` | Erreur destructrice. | Ne pas utiliser seul pour porter l’erreur. |
| `success`, `warning`, `info` | États et messages. | Icône ou texte en complément de la couleur. |
| `ring` | Anneau de focus. | Visible sur tous les fonds. |

## 3. Exemple de socle CSS

```css
:root {
  --primitive-color-neutral-50: #f8fafc;
  --primitive-color-neutral-900: #0f172a;
  --primitive-color-blue-600: #2563eb;
  --primitive-color-blue-400: #60a5fa;
  --space-1: 4px;
  --space-2: 8px;
  --space-4: 16px;
  --space-6: 24px;
  --radius-md: 8px;
  --duration-fast: 120ms;
  --duration-base: 180ms;

  --color-background: var(--primitive-color-neutral-50);
  --color-foreground: var(--primitive-color-neutral-900);
  --color-primary: var(--primitive-color-blue-600);
  --color-on-primary: #ffffff;
  --color-ring: var(--primitive-color-blue-600);
  --button-primary-bg: var(--color-primary);
  --button-primary-fg: var(--color-on-primary);
  --button-height-md: 40px;
  --button-radius: var(--radius-md);
}

[data-theme="dark"] {
  --color-background: var(--primitive-color-neutral-900);
  --color-foreground: var(--primitive-color-neutral-50);
  --color-primary: var(--primitive-color-blue-400);
  --color-on-primary: var(--primitive-color-neutral-900);
  --color-ring: var(--primitive-color-blue-400);
}
```

Les valeurs ci-dessus sont un exemple minimal : mesurer les contrastes et adapter les valeurs à la marque et au projet.

## 4. Starter JSON de tokens

Adopter ce format ou le format déjà utilisé par le projet. Ne pas créer de second système si un socle existe.

```json
{
  "version": "1.0",
  "primitive": {
    "color": {
      "neutral-50": "#f8fafc",
      "neutral-900": "#0f172a",
      "blue-600": "#2563eb",
      "blue-400": "#60a5fa"
    },
    "space": { "1": "4px", "2": "8px", "4": "16px", "6": "24px" },
    "radius": { "sm": "4px", "md": "8px", "lg": "12px" },
    "duration": { "fast": "120ms", "base": "180ms", "slow": "320ms" }
  },
  "semantic": {
    "light": {
      "background": "{primitive.color.neutral-50}",
      "foreground": "{primitive.color.neutral-900}",
      "primary": "{primitive.color.blue-600}",
      "on-primary": "#ffffff",
      "ring": "{primitive.color.blue-600}"
    },
    "dark": {
      "background": "{primitive.color.neutral-900}",
      "foreground": "{primitive.color.neutral-50}",
      "primary": "{primitive.color.blue-400}",
      "on-primary": "{primitive.color.neutral-900}",
      "ring": "{primitive.color.blue-400}"
    }
  },
  "component": {
    "button": {
      "height-md": "40px",
      "radius": "{primitive.radius.md}",
      "primary-bg": "{semantic.primary}",
      "primary-fg": "{semantic.on-primary}"
    }
  }
}
```

Le format des références entre accolades est une convention de documentation : l’outil qui consomme les tokens doit être celui du projet, sans script improvisé.

## 5. Typographie et espacement

Définir une échelle courte : petit texte 12–14 px, texte courant 16 px, sous-titre 18–20 px, titre 24–32 px, titre de page 36–48 px. Chaque niveau fixe taille, hauteur de ligne, graisse et usage. Limiter les variantes pour préserver la hiérarchie. Le texte de formulaire reste à 16 px minimum sur mobile pour éviter le zoom involontaire.

Utiliser l’échelle d’espacement pour les marges internes et externes. Préférer un espacement plus grand entre les groupes qu’entre les éléments d’un même groupe, afin de rendre la structure visible sans bordures superflues.

## 6. Spécification de composant

Pour chaque composant, documenter :

| Rubrique | Contenu attendu |
| --- | --- |
| Anatomie | Parties, ordre, éléments obligatoires et optionnels. |
| Variantes | Primaire, secondaire, discrète, destructive ; ne pas multiplier sans besoin. |
| Tailles | Petite, moyenne, grande ; hauteurs et espacements en tokens. |
| États | Normal, survol, actif, focus visible, désactivé, chargement, erreur, sélection, vide. |
| Comportement | Clavier, clic, ouverture/fermeture, focus initial et retour du focus. |
| Responsive | Passage en pleine largeur, empilement, troncature, zones tactiles. |
| Accessibilité | Rôle, nom, description, contraste, annonces, réduction du mouvement. |
| Contenu | Longueur des libellés, casse, messages d’erreur, langue. |
| Tokens | Liste des tokens consommés. |

Composants prioritaires : bouton, champ, liste déroulante, case à cocher, radio, interrupteur, carte, alerte, modale, menu, onglet, tableau, pagination, notification, infobulle.

## 7. Handoff

Un handoff utile contient : source de vérité des tokens, maquette ou description d’écran, spécifications de composants, états, comportement responsive, règles de contenu, critères d’accessibilité et liste des points non couverts. Signaler explicitement ce qui reste à valider par un humain. Ne pas joindre de captures ou d’assets lourds sans demande.

## 8. Contrôle avant livraison

- Aucun composant ne consomme une primitive directement.
- Le mode sombre remappe les tokens sémantiques et garde les contrastes.
- Tous les états interactifs et les états vide/erreur/chargement sont décrits.
- Le focus clavier est visible et l’ordre de tabulation est logique.
- Les tailles tactiles et les espacements sont cohérents.
- Les tokens portent des noms stables, lisibles et documentés.
- Aucun script, CDN, service d’images ou dépendance n’a été ajouté par cette compétence.
