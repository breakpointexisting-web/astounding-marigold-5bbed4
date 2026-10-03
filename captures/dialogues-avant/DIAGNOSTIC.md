# Diagnostic — Fenêtres modales non adaptatives (PC / zoom / échelle Windows)

Date : 2026-10-03 · Reproduction : page `/demo` (données mock, sans base), Chromium headless,
viewport 1536×900 CSS px, devicePixelRatio 1,25 (Windows 125 %) — cas signalé par l'utilisateur.

---

## 1. Inventaire des composants de fenêtre

### Composants de base (primitives UI)

| Composant | Fichier | Ligne | Rôle |
|---|---|---|---|
| **`DialogContent`** | `src/components/ui/dialog.tsx` | 49 (classes de base : ligne 98) | **Composant de base de toutes les modales** (Radix `Dialog`) |
| `AlertDialogContent` | `src/components/ui/alert-dialog.tsx` | 47 | Variante Radix `AlertDialog`, même gabarit CSS (copie du pattern), **n'hérite pas** de `DialogContent` |
| `SheetContent` | `src/components/ui/sheet.tsx` | 47 | Panneau latéral Radix — utilisé **uniquement** par `ui/sidebar.tsx` (menu de navigation → **hors périmètre**) |
| `DrawerContent` | `src/components/ui/drawer.tsx` | 48 | Tiroir `vaul` — **non utilisé** dans les vues |
| `CommandDialog` | `src/components/ui/command.tsx` | 32 | Basé sur `DialogContent` — **non utilisé** dans les vues |

Comportement mobile (< 640 px) commun : feuille du bas définie en CSS global dans
`src/app/globals.css` **lignes 1765–1820** (pleine largeur, poignée, footer collant ligne 1808).

### Partagent-ils un composant de base ?

**Oui, à une exception près.** Les **30 fenêtres** de l'application passent toutes par
`DialogContent` (`src/components/ui/dialog.tsx:49`). Seule la fenêtre de confirmation
`tasrih-pre-declaration-panel.tsx:645` utilise `AlertDialogContent` (gabarit CSS identique,
composant distinct). `SheetContent`/`DrawerContent` ne servent aucune vue métier.

### Les 31 fenêtres (fichier : ligne)

| Vue | Fenêtres |
|---|---|
| `views/contract-sign-dialog.tsx` | **Signatures du contrat** (:180) |
| `views/reservations-view.tsx` | détail réservation (:521), nouvelle/modifier réservation (:1069) |
| `views/inspection-form.tsx` | état des lieux (:158) |
| `views/invoices-view.tsx` | détail facture (:356), nouvelle facture (:586) |
| `views/vehicles-view.tsx` | :432, :495, :988, :1541 (dont détail + ajout véhicule) |
| `views/clients-view.tsx` | :400, :650 (détail + nouveau client) |
| `views/maintenance-view.tsx` | :367, :532 |
| `views/infractions-view.tsx` | :602 |
| `views/infraction-detail-dialog.tsx` | :246, :273, :769, :846, :935 |
| `views/blacklist-view.tsx` | :204 |
| `views/settings-view.tsx` | :330 |
| `views/tasrih-declarations-view.tsx` | :538 |
| `views/tasrih-documents-section.tsx` | :747 |
| `views/tasrih-vehicles-view.tsx` | :559, :623 |
| `views/tasrih-pre-declaration-panel.tsx` | :631 (Dialog) + **:645 (AlertDialog)** |
| `shared/user-menu.tsx` | :511, :711 (profil utilisateur) |

---

## 2. Fenêtre « Signatures du contrat » — pourquoi le contenu déborde

Trois causes se combinent (mesures réelles, 1536×900 @ DPR 1,25) :

### Cause A — La fenêtre est plafonnée à **512 px** au lieu des 768 px demandés

`DialogContent` de base porte `sm:max-w-lg` (32 rem = **512 px**) — `dialog.tsx:98`.
La fenêtre de signatures passe `max-w-3xl` (768 px) — `contract-sign-dialog.tsx:180` —
mais **tailwind-merge ne déduplique pas** `max-w-3xl` (sans variante) et `sm:max-w-lg`
(avec variante `sm:`) : les deux classes restent dans le DOM (vérifié) :

```
… sm:max-w-lg max-w-3xl max-h-[92vh] w-[95vw] sm:w-auto overflow-y-auto …
```

Dans la cascade Tailwind v4, les utilitaires à variante média sont émis **après** les
non-préfixés → `sm:max-w-lg` gagne à partir de 640 px. **Mesuré : `max-width: 512px` calculé,
alors que 768 px étaient demandés.** Ce bug frappe les 30 fenêtres : toutes celles qui
demandent `max-w-2xl` (672 px) ou `max-w-3xl` (768 px) restent bloquées à 512 px sur PC.

### Cause B — La piste de grille est forcée à **828 px** par le pied de 5 boutons

`DialogContent` est `display: grid` + `sm:w-auto` (largeur par le contenu, plafonnée par A).
Les items de grille ont `min-width: auto` : la piste implicite ne peut pas rétrécir sous le
**min-content** des enfants. Or le pied (`DialogFooter` = `flex sm:flex-row` sans retour à
la ligne) contient 5 boutons, et le composant `Button` a `whitespace-nowrap` en base
(`button.tsx:7`) : le min-content du pied = somme des 5 libellés entiers ≈ **828 px**.

**Mesuré : `grid-template-columns: 828.013px`** dans une fenêtre de 512 px
(scrollWidth 876 > clientWidth 510 → **barre de défilement horizontale**, textes coupés à
droite). Toute la colonne de contenu — en-tête, textes, zones de signature — est couchée
sur 828 px.

### Cause C — Le canvas de signature prend la largeur de la piste (828 px), pas de la fenêtre

`SignaturePad` rend `<canvas className="h-32 w-full">` (`signature-pad.tsx:130`) : le canvas
fait 100 % de son conteneur, lequel fait la largeur de la piste de grille = 828 px.
**Mesuré : canvas 790 px CSS dans une fenêtre de 512 px → « les zones de signature dépassent
de la fenêtre »** (bord droit du canvas à x=1345, fenêtre finit à x=1024).

S'y ajoutent deux défauts du canvas indépendants de la largeur :
- `setupCanvas()` fige `canvas.width = offsetWidth × devicePixelRatio` **une seule fois**
  (montage / changement de `initialSignature`) ; au redimensionnement de la fenêtre ou au
  zoom, l'attribut ne suit pas → signature étirée/floue ;
- ce même `setupCanvas()` repeint un fond blanc et **efface le dessin** ; appelé à nouveau
  quand la signature initiale arrive du fetch (re-render), il efface le tracé en cours.
  (Les données base64 déjà envoyées via `onChange` ne sont pas perdues, mais l'affichage oui,
  et aucune sauvegarde du bitmap n'est faite au resize.)

### Conséquences mesurées à 1536×900 @125 %

| Fenêtre | Largeur mesurée | Voulue | Débordement |
|---|---|---|---|
| Signatures du contrat | 512 px | 768 px | scroll horizontal 876>510 ; canvas 790 px hors fenêtre ; 3 boutons du pied hors fenêtre |
| Détail réservation | 512 px | 768 px | pied à y=1090 → **invisible** (écran 900 px) |
| État des lieux | 512 px | 768 px | contenu 1721 px ; pied à y=1734 → invisible |
| Nouvelle réservation | 512 px | 672 px | (pas de débordement, mais largeur fausse) |
| Nouveau véhicule | 512 px | 672 px | contenu 1769 px ; pied à y=1790 → invisible |
| Nouveau client | 512 px | 672 px | contenu 1092 px ; pied à y=1114 → invisible |

Sur mobile (< 640 px) : pas de débordement horizontal (feuille du bas pleine largeur,
pied empilé et collant en bas — `globals.css:1808`), mais l'en-tête défile et la hauteur
utilise `min(90vh, 100dvh)` (vh, pas dvh).

---

## 3. Plan de correction proposé

**Principe : corriger à la source (composant de base), pas fenêtre par fenêtre.**
Aucun changement au menu de navigation (sidebar/Sheet) ni à la logique d'enregistrement
des signatures (routes `/api/.../sign`, `onChange`, PNG base64 — intouchés).

1. **`src/components/ui/dialog.tsx` (base, profite aux 30 fenêtres)**
   - Retirer `sm:max-w-lg` de la base ; le plafond par défaut (512 px) devient
     `max-w-lg` **sans variante**, donc réellement surchargeable par les appelants
     (tailwind-merge déduplique enfin) → `max-w-2xl`/`max-w-3xl` des vues reprennent effet.
   - Largeur : `w-[90vw]` sur téléphone (exigence ~90 %) et `sm:w-auto` (contenu, plafonné)
     — les 30 appelants seront allégés de leurs `w-[95vw] sm:w-auto` répétés (une seule
     source de vérité).
   - Anti-débordement structurel : `min-w: 0` sur les items de grille (`[&>*]:min-w-0`) pour
     que la piste obéisse au plafond de la fenêtre, et `DialogFooter` de base en
     `flex-wrap` sur ≥ sm (les boutons passent à la ligne au lieu de forcer la largeur).
   - Hauteur : `max-h` de base en **dvh** (ex. `max-h-[92dvh]`), `overflow-y-auto` conservé.
   - En-tête et pied **toujours visibles** : `DialogHeader` en `sticky top-0` et
     `DialogFooter` en `sticky bottom-0` avec fond opaque (`bg-card` + séparateur) —
     valable desktop **et** mobile (remplace/étend la règle mobile existante de
     `globals.css:1808`).
2. **`src/components/ui/alert-dialog.tsx`** — même correction `sm:max-w-lg` → sans variante.
3. **`src/components/shared/signature-pad.tsx`**
   - `ResizeObserver` : quand la largeur CSS du canvas change, sauvegarder le bitmap
     courant, retailler `canvas.width = largeur × devicePixelRatio`, repeindre le fond et
     **redessiner la signature conservée** → net (DPR) et sans perte au resize/zoom.
   - Ne plus écraser le dessin quand l'effet se rejoue sans changement de taille.
4. **`src/components/views/contract-sign-dialog.tsx`**
   - Les deux blocs de signature côte à côte sur écran large (`sm:grid-cols-2`).
   - Nettoyage du `className` local (les `w-[95vw] sm:w-auto overflow-y-auto` deviennent
     inutiles, gérés par la base).
   - Mêmes allègements dans les autres vues (suppression des doublons devenus inutiles) —
     sans toucher à leur contenu métier.
5. **`src/app/globals.css` (bloc mobile 1765–1820)**
   - Largeur de la feuille : 90 vw (au lieu de 100 vw) **ou** pleine largeur conservée
     (voir question) ; hauteur en dvh ; en-tête collant ajouté ; les `!important`
     d'anciens contournements sont revus uniquement si nécessaire.

### Vérification prévue (après accord)

- Fenêtres : Signatures du contrat, Nouvelle réservation, Détail réservation, État des lieux
  (+ captures des autres).
- Grille : largeurs 320 / 390 / 768 / 960 / 1024 / 1097 / 1280 / 1536 / 1920 px ;
  hauteurs 600 / 720 / 900 / 1080 px ; zoom 100 / 150 / 200 % (simulés par viewport CSS +
  devicePixelRatio, équivalent rendu) ; thèmes clair/sombre ; FR et AR (RTL).
- Critères mesurés automatiquement dans le DOM (en plus des captures) :
  `scrollWidth ≤ clientWidth` (aucune barre horizontale), aucun élément au-delà du bord de
  la fenêtre, en-tête et boutons d'action dans le viewport, défilement vertical interne.
- Signature : dessin au pointeur → « Enregistrer » → données bien émises et signature
  réaffichée dans le pad et sur la fiche contrat.
