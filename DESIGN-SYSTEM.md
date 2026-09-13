# AHMED-RED-CARS — Système visuel propriétaire

> Direction artistique : **« Encre · Ivoire · Rouge »**
> Références mentales : éditorial premium + automobile + artisanat marocain.

Ce document décrit le *système*, pas une palette. Chaque token a un rôle, chaque
espace une raison, chaque composant appartient à la même famille.

---

## 1. La matière première, retravaillée

Les quatre couleurs fondamentales (White, Ivory, Dark, Red) ne sont **jamais**
utilisées telles quelles. Elles sont chauffées ou assourdies pour appartenir à
une seule et même température chromatique.

| Rôle | Token | Valeur | Caractère |
|---|---|---|---|
| Encre (noir) | `--ink` | `#1a1712` | noir *chauffé* — jamais `#000`, jamais bleuté |
| Encre profonde | `--ink-soft` | `#2a241c` | pour le texte courant |
| Encre douce | `--ink-mute` | `#4a4238` | pour les légendes |
| Papier (ivoire) | `--paper` | `#f6f2ea` | blanc *chauffé* — jamais clinique, jamais beige lourd |
| Papier surélevé | `--paper-raised` | `#fdfbf6` | cartes, modales, surfaces flottantes |
| Papier creusé | `--paper-deep` | `#efe8db` | fonds enfoncés, sections secondaires |
| **Rouge signature** | `--brand` | `#c22121` | carmin assourdi, profond, digne |
| Rouge hover | `--brand-hover` | `#a61919` | |
| Rouge profond | `--brand-deep` | `#8f1414` | états destructifs, texte sur teinte |
| Rouge teinté | `--brand-soft` | `#f7e6e2` | fonds de statut « danger », chips |
| Laiton | `--brass` | `#8a6d3b` | accent neutre chaud (remplace l'or cliché et le bleu générique) |
| Laiton doux | `--brass-soft` | `#efe6d2` | |

**Mode sombre** : l'ébène remplace le bleu nuit. `#15120e` (fond), `#ece5d8`
(texte), `#d64545` (rouge éclairci pour conserver le contraste). Tous les tokens
sont des variables CSS : une classe change, toute l'interface bascule sans
réécriture.

---

## 2. Rôles des couleurs (hiérarchie chromatique)

- **L'encre** porte la structure : texte, bouton principal, sidebar, charts.
  C'est la couleur du *produit*.
- **L'ivoire** porte le calme : le fond est une surface de repos, pas un décor.
- **Le rouge** est une *signature* : jamais décoratif, jamais la couleur de tous
  les boutons. Il marque les CTA stratégiques (se connecter, nouvelle
  réservation, actions de validation), le point de navigation actif, les alertes,
  les états destructifs et les indicateurs d'urgence.
- **Le laiton** remplace le bleu/violet « SaaS » : accents secondaires,
  métadonnées, statut « réservé », jauges de paiement.

Le rouge n'apparaît qu'en **petite quantité** : un liseré de 3 px dans la
navigation, un point, un bouton, un état. C'est cette rareté qui en fait une
marque.

---

## 3. Couleurs sémantiques (assourdies pour rester dans la famille)

| Sémantique | Light | Dark | Usage |
|---|---|---|---|
| `success` | `#1f6e43` | `#5aa07a` | disponible, payé, actif, terminé, vérifié |
| `warning` | `#a95c0a` | `#d3924a` | en attente, partiel, maintenance, no-show |
| `info` | `#39608a` | `#7ba3c7` | loué, confirmé, planifié (acier, pas bleu pur) |
| `destructive` | `#8f1414` | `#e05656` | annulé, rejeté, suppression |

Les statuts utilisaient 12 teintes saturées (`emerald/blue/amber/violet/cyan/…`).
Ils n'en utilisent plus que **4**, toutes assourdies : la hiérarchie redevient
lisible et le rouge ne se confond plus avec la couleur de marque.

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
- Fontes **auto-hébergées** (Fontsource) : aucune dépendance à Google Fonts,
  chargement fiable et stable.

---

## 5. Surfaces, profondeur & lumière

- **Aucun dégradé décoratif.** Les anciens `bg-gradient-primary` (encre →
  encre plus claire) sont devenus des surfaces **à plat** avec un simple liseré
  supérieur imperceptible (`inset 0 1px 0 rgba(255,255,255,.08)`) : la
  profondeur vient de la matière, pas du dégradé.
- Les ombres sont **chaudes** (`rgba(26,23,18,…)`) et contrôlées ; jamais
  d'ombres géantes ni de glassmorphism inutile.
- Les bordures sont des **cheveux** (`--border: #e4dbc9`) : elles séparent sans
  dessiner de boîtes.
- Rayons : `12px` pour les cartes, `8px` pour les contrôles. Cohérents partout.

---

## 6. Le rouge comme signature (discipline)

Où le rouge est autorisé :

- CTA stratégiques (connexion, nouvelle réservation) — `variant="brand"` ;
- liseré latéral de l'item de navigation actif (3 px) ;
- badge de notification, point « maintenance » ;
- états d'urgence, impayés, annulation, blacklist ;
- focus ring (`--ring: var(--brand)`) : le focus est **rouge**, donc repérable ;
- une fine ligne de 1 px en haut de la page de connexion.

Où il est interdit : les titres, le texte courant, les bordures structurelles,
les fonds, la couleur par défaut des boutons (qui reste encre).

---

## 7. Motion

Rares et intentionnelles : `duration-150/200`, `active:scale-[0.985]` sur les
boutons, transitions d'opacité/position des vues (`framer-motion`, 200 ms),
micro-hover sur les cartes. Rien ne flotte, rien ne ralentit.

---

## 8. Accessibilité

- Focus ring rouge visible partout (boutons, inputs, select).
- Le rouge de marque n'est utilisé pour le texte **que** sur fond teinté clair
  ou en grande taille (contraste ≥ 4.5:1) ; en mode sombre il est éclairci
  (`#d64545`).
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
