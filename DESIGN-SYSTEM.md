# AHMED-RED-CARS — Système visuel propriétaire

> Direction artistique : **« Marine · Champagne · Rouge »**
> Références mentales : l'identité d'origine de la marque (navy + champagne),
> enfin systématisée — éditorial premium + automobile + élégance bancaire.

Ce document décrit le *système*, pas une palette. Chaque token a un rôle, chaque
espace une raison, chaque composant appartient à la même famille.

---

## 1. La matière première, retravaillée

Les trois couleurs fondamentales de l'identité (Marine, Champagne, Rouge) ne
sont **jamais** utilisées telles quelles. Elles sont ajustées (désaturées,
chauffées) pour appartenir à une seule et même famille chromatique.

| Rôle | Token | Valeur | Caractère |
|---|---|---|---|
| Marine | `--ink` | `#0f172a` | navy profond — la couleur *structurelle* |
| Marine claire | `--ink-soft` | `#1e293b` | titres secondaires, hiérarchie |
| Marine douce | `--ink-mute` | `#475569` | paragraphes, légendes |
| Surface | `--paper` | `#f4f6f9` | fond clair, légèrement froid |
| Surface surélevée | `--paper-raised` | `#ffffff` | cartes, modales |
| Surface creusée | `--paper-deep` | `#eef1f6` | fonds enfoncés, sections secondaires |
| **Champagne** | `--champagne` | `#b8a99a` | lumière chaude, bordures, ring, accents |
| Champagne clair | `--champagne-light` | `#c9bdb0` | hover, détails |
| Champagne foncé (bronze) | `--brass` | `#8a6d3b` | accents *texte* lisibles |
| Champagne doux | `--brass-soft` | `#f0e8d4` | surfaces teintées |
| **Rouge signature** | `--brand` | `#b3202b` | carmin profond, digne |
| Rouge hover | `--brand-hover` | `#991a24` | |
| Rouge profond | `--brand-deep` | `#7a151d` | états destructifs |
| Rouge teinté | `--brand-soft` | `#f9e8e9` | fonds « danger », chips |

**Mode sombre** : bleu nuit marine (jamais noir neutre). `#0a1322` (fond),
`#e2e8f0` (texte), `#e05555` (rouge éclairci pour conserver le contraste).
Tous les tokens sont des variables CSS : une classe change, toute l'interface
bascule sans réécriture.

---

## 2. Rôles des couleurs (hiérarchie chromatique)

- **Le marine** porte la structure : texte, bouton principal, sidebar, charts.
  C'est la couleur du *produit*.
- **Le champagne** porte la lumière : fonds teintés, bordures, ring de focus,
  accents chauds. Jamais « or » criard.
- **Le rouge** est une *signature* : jamais décoratif, jamais la couleur de tous
  les boutons. Il marque les CTA stratégiques (connexion, nouvelle réservation),
  le point de navigation actif, les alertes, les états destructifs et l'urgence.

Le rouge n'apparaît qu'en **petite quantité** : un liseré de 3 px dans la
navigation, un point, un bouton, un état. C'est cette rareté qui en fait une
marque — le nom même de l'agence.

---

## 3. Couleurs sémantiques (assourdies pour rester dans la famille)

| Sémantique | Light | Dark | Usage |
|---|---|---|---|
| `success` | `#047857` | `#34a877` | disponible, payé, actif, terminé, vérifié |
| `warning` | `#b45309` | `#e0a455` | en attente, partiel, maintenance, no-show |
| `info` | `#0369a1` | `#5ea8d6` | loué, confirmé, planifié (acier) |
| `destructive` | `#b91c1c` | `#e06666` | annulé, rejeté, suppression |

Les statuts utilisaient 12 teintes saturées (`emerald/blue/amber/violet/cyan/…`).
Ils n'en utilisent plus que **4**, toutes assourdies : la hiérarchie redevient
lisible et le rouge de marque ne se confond plus avec la couleur d'état.

---

## 4. Typographie

| Famille | Police | Rôle |
|---|---|---|
| Display | **Fraunces** (variable, serif éditorial) | h1–h3, chiffres d'en-tête, wordmark |
| Texte | **Instrument Sans** (variable) | corps, navigation, boutons, formulaires |
| Technique | **JetBrains Mono** (variable) | plaques, références, prix, TVA, chiffres tabulaires |

- Les titres en Fraunces donnent une présence **forte mais élégante** ; le corps
  en Instrument Sans reste neutre et très lisible.
- Les prix, plaques et références passent en **chiffres tabulaires mono** :
  alignement parfait dans les tableaux et les listes.
- Fontes **auto-hébergées** (Fontsource) : aucune dépendance à Google Fonts.

---

## 5. Surfaces, profondeur & lumière

- **Aucun dégradé décoratif.** Les anciens `bg-gradient-primary` (marine →
  marine plus clair) sont devenus des surfaces **à plat** avec un liseré
  supérieur imperceptible (`inset 0 1px 0 rgba(255,255,255,.08)`) : la
  profondeur vient de la matière, pas du dégradé.
- Les ombres sont **teintées marine** (`rgba(15,23,42,…)`) et contrôlées ;
  jamais d'ombres géantes ni de glassmorphism inutile.
- Les bordures sont des **cheveux** (`--border: #e7e2d6`) : elles séparent sans
  dessiner de boîtes.
- Rayons : `12px` pour les cartes, `8px` pour les contrôles. Cohérents partout.

---

## 6. Le rouge comme signature (discipline)

Où le rouge est autorisé :

- CTA stratégiques (connexion, nouvelle réservation) — `variant="brand"` ;
- liseré latéral de l'item de navigation actif (3 px) ;
- badge de notification, point « maintenance » ;
- états d'urgence, impayés, annulation, blacklist ;
- une fine ligne de 1 px en haut de la page de connexion.

Où il est interdit : les titres, le texte courant, les bordures structurelles,
les fonds, la couleur par défaut des boutons (qui reste marine).

---

## 7. Motion

Rares et intentionnelles : `duration-150/200`, `active:scale-[0.985]` sur les
boutons, transitions d'opacité/position des vues (`framer-motion`, 200 ms),
micro-hover sur les cartes. Rien ne flotte, rien ne ralentit.

---

## 8. Accessibilité

- Focus ring champagne visible partout (boutons, inputs, select) : bordure +
  ring 2px qui tranchent nettement avec le fond.
- Le rouge de marque n'est utilisé pour le texte **que** sur fond teinté clair
  ou en grande taille (contraste ≥ 4.5:1) ; en mode sombre il est éclairci
  (`#e05555`).
- Tailles tactiles conservées (h-9/h-10 minimum, 44 px sur mobile).
- Les statuts ne reposent plus uniquement sur la couleur (icône + libellé).

---

## 9. Fichiers structurants

| Fichier | Rôle |
|---|---|
| `src/app/globals.css` | tokens (`@theme`), thème clair/sombre, typographie, utilitaires |
| `src/app/layout.tsx` | fontes auto-hébergées + `Providers` |
| `src/components/providers.tsx` | `ThemeProvider` (next-themes) |
| `src/components/ui/*` | primitives (button, card, badge, input, dialog, …) |
| `src/lib/constants.ts` | statuts sémantiques |
| `src/lib/format.ts` | classes d'urgence |
