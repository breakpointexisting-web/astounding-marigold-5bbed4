# 3 — DESIGN TOKENS

Fichier source : `src/app/cockpit.css` (autonome, importé par `globals.css`). Chaque jeton est préfixé `--ck-` pour ne pas entrer en collision avec le système existant `--th-*`. La configuration Tailwind v4 est exposée via `@theme inline`, ce qui donne des utilitaires réels (`bg-ck-surface`, `text-ck-ink`, `rounded-ck-lg`, `shadow-ck-1`, `font-ck`, `ease-ck`) sans dupliquer une seule valeur.

## 1. Couleurs — thème CLAIR

### Neutres (10 paliers, cool gray, aucun gris chaud)

| Jeton | Hex | Rôle |
|---|---|---|
| `--ck-n-50` | `#F7F8FA` | canevas de l'application |
| `--ck-n-100` | `#F1F3F6` | surface en creux (champs, en-têtes de colonne) |
| `--ck-n-200` | `#E5E8ED` | filet standard (1 px) |
| `--ck-n-300` | `#D4D9E1` | filet fort (barres, séparateurs de plaque) |
| `--ck-n-400` | `#9AA3B2` | texte désactivé, texte sur aplat sombre |
| `--ck-n-500` | `#656E7C` | texte discret (légende, contexte) |
| `--ck-n-600` | `#4E5765` | texte secondaire |
| `--ck-n-700` | `#3A4250` | texte courant |
| `--ck-n-800` | `#262B35` | graphique monochrome, barre « loué » |
| `--ck-n-900` | `#12151B` | encre (titres, valeurs) |

### Marque — grenat froid, distinct du danger

| Jeton | Hex | Usage |
|---|---|---|
| `--ck-brand-50` | `#FBF3F4` | lavis (jamais un fond de carte) |
| `--ck-brand-200` | `#EBC3C9` | filet marque |
| `--ck-brand-600` | `#8E1B2B` | **aplat CTA** (seule occurrence pleine) |
| `--ck-brand-700` | `#7A1624` | survol, texte marque sur blanc |
| `--ck-brand-800` | `#65121E` | enfoncement |
| `--ck-brand-ink` | `#7A1624` | texte marque |

### Sémantiques — 4 rôles × 3 surfaces (fond / texte / bordure)

| Rôle | Texte | Fond (lavis) | Bordure | Aplat plein | Encre sur aplat |
|---|---|---|---|---|---|
| Danger | `#B42318` | `#FEF3F2` | `#FECDCA` | `#B42318` | `#FFFFFF` |
| Attention | `#8A4B08` | `#FFFAEB` | `#FEDF89` | `#F5A524` | `#12151B` |
| Succès | `#067647` | `#ECFDF3` | `#ABEFC6` | `#079455` | `#FFFFFF` |
| Information | `#175CD3` | `#EFF8FF` | `#B2DDFF` | `#1570EF` | `#FFFFFF` |

> Le rouge de marque n'est **jamais** utilisé pour un état négatif, et `#B42318` n'est **jamais** utilisé comme couleur d'identité. Les deux rouges diffèrent par la teinte (356° contre 6°), la luminosité (L\* 35 contre L\* 40) et surtout par la forme du composant qui les porte.

## 2. Couleurs — thème SOMBRE

| Jeton | Hex | Rôle |
|---|---|---|
| `--ck-bg` | `#06080B` | canevas |
| `--ck-surface` | `#0E1117` | carte |
| `--ck-raised` | `#141922` | carte surélevée, segment « réservé » |
| `--ck-sunken` | `#0A0D12` | creux |
| `--ck-hover` / `--ck-selected` | `#161B23` / `#1A212B` | survol / sélection |
| `--ck-line` / `--ck-line-strong` | `#1F2632` / `#2D3644` | filet / filet fort |
| `--ck-ink` | `#EEF1F5` | encre |
| `--ck-text` | `#CBD3DE` | texte courant |
| `--ck-muted` | `#9CA7B6` | secondaire |
| `--ck-subtle` | `#8A95A5` | discret |
| `--ck-brand` | `#A82438` | aplat CTA (blanc 7,06:1) |
| `--ck-brand-ink` | `#F4A5AE` | texte marque |
| Danger | `#FDA29B` sur `#2A1414` | |
| Attention | `#F7C77A` sur `#251B0C` | |
| Succès | `#7AD8A9` sur `#0B2118` | |
| Information | `#86BEFC` sur `#0D1B2E` | |

Remarque de méthode : en sombre, les sémantiques s'inversent *en valeur* (le texte devient clair et le lavis devient très sombre) mais **jamais en rôle** : le danger reste le danger, et l'aplat de danger garde son encre blanche.

## 3. Contraste WCAG AA — vérifié paire par paire

Calcul : luminance relative sRGB, ratio `(L1+0,05)/(L2+0,05)`. Seuil 4,5:1 pour tout texte, 3:1 pour les éléments non textuels. Ces paires sont **figées dans `tests/cockpit-v2.test.ts`** : toute régression de token échoue la CI.

| Paire (thème clair) | Ratio | Paire (thème sombre) | Ratio |
|---|---|---|---|
| encre `#12151B` / canevas `#F7F8FA` | 17,20 | encre `#EEF1F5` / surface `#0E1117` | 16,68 |
| encre / surface `#FFFFFF` | 18,28 | encre / canevas `#06080B` | 17,70 |
| texte `#3A4250` / surface | 10,12 | texte `#CBD3DE` / surface | 12,52 |
| secondaire `#4E5765` / surface | 7,30 | secondaire `#9CA7B6` / surface | 7,75 |
| discret `#656E7C` / surface | 5,15 | discret `#8A95A5` / surface | 6,23 |
| discret / canevas | 4,85 | discret / carte surélevée `#141922` | 5,81 |
| blanc / marque `#8E1B2B` | **8,97** | blanc / marque `#A82438` | **7,06** |
| marque-texte `#7A1624` / lavis `#FBF3F4` | 9,77 | marque claire `#F4A5AE` / lavis `#2B1218` | 9,01 |
| danger `#B42318` / blanc | 6,57 | danger `#FDA29B` / surface | 9,74 |
| danger / lavis `#FEF3F2` | 6,05 | danger / lavis `#2A1414` | 8,95 |
| attention `#8A4B08` / blanc | 6,79 | attention `#F7C77A` / surface | 12,06 |
| attention / lavis `#FFFAEB` | 6,51 | attention / lavis `#251B0C` | 10,80 |
| encre / aplat attention `#F5A524` | 8,96 | encre / aplat attention | 8,96 |
| succès `#067647` / blanc | 5,69 | succès `#7AD8A9` / surface | 11,00 |
| succès / lavis `#ECFDF3` | 5,40 | succès / lavis `#0B2118` | 9,82 |
| info `#175CD3` / blanc | 5,99 | info `#86BEFC` / surface | 9,71 |
| info / lavis `#EFF8FF` | 5,57 | info / lavis `#0D1B2E` | 8,89 |

Les seuls jetons sous 4,5:1 sont `--ck-disabled` (2,54 — texte désactivé, exempté par WCAG 1.4.3) et `--ck-line` (1,23 — filet de 1 px, non porteur d'information seule : chaque segment coloré est doublé d'une légende textuelle).

## 4. Typographie

**Famille** : IBM Plex Sans (latin) + IBM Plex Sans Arabic (arabe), auto-hébergées, `font-display: swap`, `unicode-range` arabe isolé. Justification en une phrase : Plex est dessinée pour les interfaces techniques, possède des chiffres tabulaires natifs, un `1` avec empattement (lisible en colonne de montants) et — argument décisif — **la même famille existe en arabe**, dessinée par le même atelier, donc l'écran ne change pas de voix quand il change de langue.

| Rôle | Jeton | Taille / interligne | Graisse | Interlettrage |
|---|---|---|---|---|
| Valeur KPI | `--ck-t-kpi` | 28 / 32 px | 600 | −0,022 em |
| Titre d'écran | `--ck-t-h1` | 22 / 28 px | 600 | −0,017 em |
| Titre de bloc | `--ck-t-h2` | 15 / 22 px | 600 | −0,006 em |
| Corps / ligne de données | `--ck-t-body` | 14 / 21 px | 400 | 0 |
| Méta dense | `--ck-t-sm` | 13 / 20 px | 400–500 | 0 |
| Légende, contexte | `--ck-t-meta` | 12 / 16 px | 400 | 0 |
| Étiquette capitales | `--ck-t-micro` | 11 / 14 px | 500 | +0,07 em |
| (mobile, valeur KPI) | — | 22 / 28 px | 600 | −0,018 em |

**Chiffres** : `font-variant-numeric: tabular-nums` + `font-feature-settings: "tnum" 1` sur `.ck-num`, les KPI, les tableaux et `<time>` — les colonnes de montants s'alignent sans espacement manuel. Les chiffres restent en latin dans les deux langues et sont isolés par `dir="ltr"` + `unicode-bidi: isolate`, y compris en arabe.

**Format des montants** : `32 544 MAD` — espace insécable comme séparateur de milliers (U+00A0), espace insécable avant `MAD`, zéro décimale (le dirham ne s'affiche pas en centimes sur un tableau de bord). Au-delà du million, la valeur complète reste la règle (`1 248 600 MAD`) ; la forme compacte (`1,2 M MAD`) n'existe que contrainte par la largeur, via `compactMAD()` qui conserve toujours le libellé complet en `title`.

## 5. Grille, espacement, rayons

- **Base 4 px**, échelle utile `4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48`. Aucune valeur hors échelle dans les composants (contrôlé par `tests/mobile-design-system.test.ts`).
- **Grille écran** : 12 colonnes au-delà de 1280 px (contenu 7/5 + pleine largeur), 3 colonnes à 1024 px, 2 colonnes à 768 px, 1 colonne en dessous — les KPI passent de 5 à 3 puis 2 puis **1 par ligne** (une carte par KPI, valeur non tronquée).
- **Marges** : `16 px` mobile, `20 px` à 640 px, `24 px` au-delà de 1024 px. Interbloc `16 px`, intra-carte `16 px`, `8 px` entre deux lignes de données.
- **Rayons** : `xs 4` (plaque, pastille) · `sm 6` (champ, badge) · `md 8` (bouton, ligne) · `lg 12` (**carte**, valeur unique et assumée) · `xl 16` (panneau flottant) · `full 999` (pastille de compteur).

## 6. Élévations, bordures, mouvement

| Jeton | Valeur | Usage |
|---|---|---|
| `--ck-shadow-1` | `0 1px 2px rgb(11 13 18 / .04)` | carte au repos (imperceptible, juste un contact) |
| `--ck-shadow-2` | `0 1px 2px …, 0 8px 24px -16px rgb(11 13 18 / .18)` | survol de carte, menu |
| `--ck-shadow-pop` | `0 12px 32px -8px …, 0 2px 6px -2px …` | commande ⌘K, tiroir, toast |
| filet | `1 px solid var(--ck-line)` | seule séparation admise entre deux surfaces |
| `--ck-dur-1` | `120 ms` | survol, changement de couleur |
| `--ck-dur-2` | `180 ms` | ouverture de panneau, bascule d'onglet |
| `--ck-dur-3` | `280 ms` | entrée de la commande, tiroir mobile |
| `--ck-ease` | `cubic-bezier(.2,.7,.2,1)` | courbe unique ; rien ne rebondit |
| `--ck-icon-stroke` | `1.5 px` | **poids de trait unique** de toute l'iconographie |

`prefers-reduced-motion: reduce` ramène toutes les durées à 0,001 ms dans le périmètre `.ck` — vérifié dans la feuille de style, pas laissé au hasard.

## 7. Configuration Tailwind (extraite de `@theme inline`)

```css
@theme inline {
  /* surfaces + texte */
  --color-ck-bg: var(--ck-bg);
  --color-ck-surface: var(--ck-surface);
  --color-ck-raised: var(--ck-raised);
  --color-ck-sunken: var(--ck-sunken);
  --color-ck-hover: var(--ck-hover);
  --color-ck-selected: var(--ck-selected);
  --color-ck-line: var(--ck-line);
  --color-ck-line-strong: var(--ck-line-strong);
  --color-ck-ink: var(--ck-ink);
  --color-ck-text: var(--ck-text);
  --color-ck-muted: var(--ck-muted);
  --color-ck-subtle: var(--ck-subtle);
  --color-ck-disabled: var(--ck-disabled);
  --color-ck-inverse: var(--ck-inverse);

  /* marque */
  --color-ck-brand: var(--ck-brand);
  --color-ck-brand-hover: var(--ck-brand-hover);
  --color-ck-brand-press: var(--ck-brand-press);
  --color-ck-brand-soft: var(--ck-brand-soft);
  --color-ck-brand-line: var(--ck-brand-line);
  --color-ck-brand-ink: var(--ck-brand-ink);
  --color-ck-on-brand: var(--ck-on-brand);

  /* sémantiques — 4 rôles × 5 jetons, générés à l'identique */
  --color-ck-danger: var(--ck-danger);
  --color-ck-danger-soft: var(--ck-danger-soft);
  --color-ck-danger-line: var(--ck-danger-line);
  --color-ck-danger-solid: var(--ck-danger-solid);
  --color-ck-on-danger: var(--ck-on-danger);
  /* … warning, success, info : mêmes cinq lignes chacune */

  /* formes */
  --radius-ck-xs: var(--ck-radius-xs);
  --radius-ck-sm: var(--ck-radius-sm);
  --radius-ck-md: var(--ck-radius-md);
  --radius-ck-lg: var(--ck-radius-lg);
  --radius-ck-xl: var(--ck-radius-xl);

  /* typographie + mouvement + ombres */
  --font-ck: var(--ck-font-sans);
  --font-ck-ar: var(--ck-font-arabic);
  --text-ck-meta: var(--ck-t-meta);
  --text-ck-meta--line-height: var(--ck-t-meta-lh);
  --text-ck-sm: var(--ck-t-sm);
  --text-ck-sm--line-height: var(--ck-t-sm-lh);
  --text-ck-body: var(--ck-t-body);
  --text-ck-body--line-height: var(--ck-t-body-lh);
  --text-ck-h2: var(--ck-t-h2);
  --text-ck-h2--line-height: var(--ck-t-h2-lh);
  --shadow-ck-1: var(--ck-shadow-1);
  --shadow-ck-2: var(--ck-shadow-2);
  --shadow-ck-pop: var(--ck-shadow-pop);
  --ease-ck: var(--ck-ease);
}
```

Les composants n'écrivent **jamais** un hexadécimal : ils consomment `bg-ck-surface`, `text-ck-danger`, `border-ck-line`. Le seul hexadécimal toléré est dans `cockpit.css`, à l'endroit où le jeton est défini.
