# AHMED RED CARS — Système de couleurs du dashboard

> **Référence produit : la section Sinistres.** Toute évolution des autres
> modules doit reprendre sa hiérarchie, ses surfaces, ses contrôles et sa
> densité, sans modifier le module Sinistres lui-même. Le relevé opérationnel
> de cette référence se trouve dans [`docs/SINISTRES-REFERENCE.md`](docs/SINISTRES-REFERENCE.md).

> Une couleur possède un rôle fonctionnel constant. La hiérarchie de lecture est
> d’abord portée par la typographie, l’espacement et le poids ; la couleur vient
> uniquement compléter le sens d’une information, d’un statut ou d’une action.

La source de vérité technique est `src/app/globals.css` : les tokens de `:root`
(clair) et `.dark` (sombre) sont exposés à Tailwind via `@theme inline`. Aucune
page du dashboard ne définit sa propre palette.

Le thème clair est aligné sur deux fiches de référence rangées dans
`docs/design/` : `stripe.md` (hiérarchie de texte, badges, ombres chromatiques,
rayons conservateurs) et `airbnb.md` (cartes véhicule : rayon 14 px, recette
d’élévation à trois couches).

> **Direction actuelle — AHMED RED · ardoise.** La marque est le rouge
> `#D90429` ; les neutres sont ardoise (canevas `#F8FAFC`, cartes blanches à
> filet `#E2E8F0`, titres `#0F172A`, sous-titres `#64748B`). **Le bleu vif est
> banni** : ni `blue-*`, ni `sky-*`, ni `indigo-*`, ni leurs hex (`#2563EB`,
> `#1E3A8A`, `#3B82F6`, `#EFF6FF`…). « En cours / loué » passe à la sarcelle,
> la palette data au violet/fuchsia, et la barre latérale `#0F172A` marque son
> état actif par un simple lavis blanc à 8 % plus un liseré rouge de 3 px.
> Le tableau de bord ouvre sur le Hero Banner « AHMED RED CARS Overview »
> (dégradé `#FFF1F2 → blanc`, filet `#FFE4E6`, rayon 24 px, `p-8`).
> Les sections ci-dessous décrivent l’historique « pierre chaude / Midnight
> Navy » : seules les valeurs rappelées ici font foi. Le garde-fou est
> `tests/color-system.test.ts`.

---

## 1. Surfaces et texte

### 1.1 Échelle de neutres — 10 niveaux

Tous les gris du thème clair descendent d’une seule échelle **pierre (stone)**,
**teintée chaud** (R > G > B) : c’est elle qui donne le rendu premium
chaleureux façon Apple / Airbnb / Stripe et empêche l’écran de paraître
clinique. Le niveau le plus foncé est `#1C1917` : **aucun noir pur (#000)**
dans l’interface.

| Token | Valeur | Contraste / blanc | Contraste / canevas | Usage |
|---|---:|---:|---:|---|
| `--neutral-50` | `#FFFFFF` | 1.00 | 1.06 | surface pure — cartes, en-tête, barre latérale |
| `--neutral-100` | `#F9F8F6` | 1.06 | 1.00 | canevas chaud (les 60 %) — `bg-[#F9F8F6]` |
| `--neutral-200` | `#F5F5F4` | 1.09 | 1.03 | grilles internes tableau/calendrier, séparateurs |
| `--neutral-300` | `#E7E5E4` | 1.26 | 1.18 | contours de surface — écrits `stone-200/60` |
| `--neutral-400` | `#D6D3D1` | 1.49 | 1.40 | contours de saisie |
| `--neutral-500` | `#A8A29E` | 2.52 | 2.38 | libellés de colonnes (`stone-400`), texte désactivé |
| `--neutral-600` | `#78716C` | **4.80** | **4.52** | texte atténué / sous-titres — AA sur blanc **et** canevas |
| `--neutral-700` | `#57534E` | **7.63** | **7.19** | libellés de section |
| `--neutral-800` | `#44403C` | **10.27** | **9.68** | texte courant, données |
| `--neutral-900` | `#1C1917` | **17.49** | **16.48** | titres, chiffres clés |

### 1.2 Surfaces (règle 60-30-10)

| Rôle | Token | Valeur claire | Part |
|---|---|---:|---|
| Background général (body, main) | `--background` / `--paper` | `#F9F8F6` | **60 %** blanc cassé chaud |
| Barre latérale | `--sidebar` | `#FFFFFF` | filet `stone-200/60` |
| Carte / en-tête / tableau | `--card` / `--paper-raised` | `#FFFFFF` | **30 %** blanc, rayon `xl` |
| Surface secondaire (champs) | `--surface-secondary` / `--paper-deep` | `#F5F5F4` | support |
| Survol / pression | `--surface-hover` | `#EFEEEA` | un cran sous le champ |
| Bordure de surface | `--border` | `#E7E5E4` | filet `stone-200/60` |
| Grille interne | `--neutral-200` | `#F5F5F4` | `stone-100` — tableau et calendrier |
| Contour de saisie | `--input` | `#D6D3D1` | contrôles |
| Voile de modale | `--overlay` | `--neutral-900` à 55 % | jamais `#000` |

### 1.3 Hiérarchie de texte — 5 niveaux

| Rôle | Token | Valeur | Contraste / blanc | Contraste / canevas |
|---|---|---:|---:|---:|
| Titre | `--text-title` | `--neutral-900` `#1C1917` | 17.49:1 | 16.48:1 |
| Sous-titre | `--text-subtitle` | `--neutral-600` `#78716C` | 4.80:1 | **4.52:1** |
| Texte normal | `--text-body` | `--neutral-800` `#44403C` | 10.27:1 | 9.68:1 |
| Texte atténué | `--text-faint` | `--neutral-600` `#78716C` | 4.80:1 | **4.52:1** |
| Désactivé | `--text-disabled` | `--neutral-500` `#A8A29E` | décoratif | décoratif |

Les alias historiques `--ink`, `--ink-soft`, `--ink-mute` et
`--muted-foreground` pointent vers ces cinq niveaux.

**Libellés de colonnes** (tableaux, calendrier, groupes de navigation) :
`stone-400` `#A8A29E`, 11 px, majuscules, interlettrage large. Ce ton est
décoratif (2,52:1) ; à la demande explicite de l’utilisateur
(`prefers-contrast: more`), il remonte automatiquement à `--text-subtitle`
(AA) — cf. §6.

La profondeur provient d’abord de la juxtaposition du canevas `#F9F8F6` et des
cartes blanches (contraste de surface **1.06:1**), puis du filet
`stone-200/60` et de l’**ombre de contact très basse**
`0 1px 2px rgba(16,24,40,0.04)` : les surfaces « flottent » doucement sur le
blanc cassé sans jamais le durcir. Les paliers supérieurs (`md` survol, `lg`
modales, `popover` menus) ne font qu’élargir la portée de la même teinte
chaude — jamais de noir pur, jamais d’ombre grise neutre. Le thème sombre
conserve son élévation historique. Les ombres, focus, états hover et surfaces
de saisie sont définis par tokens dans `globals.css`.

---

### 1.2 Surfaces (règle 60-30-10)

| Rôle | Token | Valeur claire | Part |
|---|---|---:|---|
| Background général | `--background` / `--paper` | `--neutral-100` `#F6F9FC` | **60 %** neutre |
| Barre latérale | `--sidebar` | `--paper-raised` `#FFFFFF` | blanc, filet 1 px |
| Carte principale / en-tête | `--card` / `--paper-raised` | `#FFFFFF` | **30 %** blanc |
| Surface secondaire | `--surface-secondary` / `--paper-deep` | `#FFFFFF` | support |
| Bordure | `--border` | `#E5EDF5` | filet 1 px — Border Default Stripe |
| Contour de saisie | `--input` | `#D7E0EB` | contrôles |
| Voile de modale | `--overlay` | `--neutral-900` à 55 % | jamais `#000` |

### 1.3 Hiérarchie de texte — 5 niveaux

| Rôle | Token | Valeur | Contraste / blanc | Contraste / canevas |
|---|---|---:|---:|---:|
| Titre | `--text-title` | `--neutral-900` `#061B31` | 17.37:1 | 16.44:1 |
| Sous-titre | `--text-subtitle` | `--neutral-700` `#42536B` | 7.83:1 | 7.41:1 |
| Texte normal | `--text-body` | `--neutral-800` `#273951` | 11.73:1 | 11.10:1 |
| Texte atténué | `--text-faint` | `--neutral-600` `#5F6F88` | 5.10:1 | **4.83:1** |
| Désactivé | `--text-disabled` | `--neutral-400` | décoratif | décoratif |

Les alias historiques `--ink`, `--ink-soft`, `--ink-mute` et
`--muted-foreground` pointent désormais vers ces cinq niveaux.

La profondeur provient d’abord de la juxtaposition du canevas `#F6F9FC` et des
cartes blanches (contraste de surface **1.06:1**), puis du filet `--border` et
de l’élévation `--elevation-sm` : la recette à trois couches du panneau de
réservation Airbnb (cerne hairline 1 px + deux portées courtes,
`docs/design/airbnb.md` §4), teintée encre navy plutôt que noir pur (principe
Stripe §6 : « always tint »). Les menus flottants suivent la recette
« Elevated » de Stripe (couche lointaine teintée + couche proche). Le thème
sombre conserve son élévation historique. Les ombres, focus, états hover et
surfaces de saisie sont définis par tokens dans `globals.css`.

---

## 2. Marque — ROUGE AHMED RED `#D90429`

Le rouge AHMED RED `#D90429` est la **seule** couleur d’accent de l’interface
(les 10 % de la règle 60-30-10), complétée par un accent secondaire jaune
`#F5B301` (`--accent-secondary*`, mise en avant non sémantique uniquement) et
par les **barres de réservation orange**, qui restent la signature de la frise
et contrastent avec le rouge.

| Token | Valeur | Rôle |
|---|---:|---|
| `--brand` (DEFAULT) | `#D90429` | normal : CTA plein, texte et icônes de marque, liseré actif, identité — 4,9:1 sur blanc |
| `--brand-hover` | `#B8001F` | survol d’un aplat de marque (blanc 6,2:1) |
| `--brand-light` | `#FFF1F2` | fond léger : pastille de marque, hero banner |
| `--brand-foreground` | `#FFFFFF` | texte posé sur un aplat de marque |
| `--brand-active` / `--brand-deep` | `#9E0019` | pression / état actif (blanc 7,4:1) |
| `--brand-border` | `#FFE4E6` | liseré de marque sur fond clair (hero banner) |
| `--brand-solid` / `-hover` / `-active` | `#D90429` / `#B8001F` / `#9E0019` | aplats porteurs de texte blanc |

Alias historiques (`--brand-bg`, `--brand-base`, `--brand-text`, `--brand-soft`)
branchés sur les mêmes valeurs — aucune couleur locale.

**Thème sombre** : `--brand` = `#FF8095` (ton texte/icône, 7,1:1 sur la carte),
`--brand-solid` = `#B8001F` (aplat porteur de texte blanc, 6,2:1).

Le rouge de marque ne signifie **ni erreur, ni impayé, ni maintenance en retard,
ni indisponibilité** : ces statuts gardent la famille `danger` rouge
(`#C13515`), sémantiquement distincte. Les actions destructives utilisent
`danger`, jamais `brand`.

---

## 3. Grammaire sémantique

Les classes `.tone-*`, `StatusBadge`, `StatusChip`, `IconTile` et
`IndicatorIcon` consomment les mêmes tokens. Un badge associe toujours texte +
pastille ou icône : la couleur n’est jamais le seul signal.

Chaque famille existe sur **deux niveaux**, pour que le thème clair soit aussi
vivant que le thème sombre sans perdre en lisibilité :

- `--X` — niveau **texte** : contraste ≥ 4.5:1 sur blanc *et* sur son fond
  teinté (AA), utilisé pour les libellés, montants et icônes porteuses de texte ;
- `--X-strong` — niveau **graphique** : teinte vive réservée aux aplats qui ne
  sont pas du texte (pastilles de statut, jauges, parts de donut, pictogramme
  d’une `IconTile`). En thème sombre, `--X-strong` renvoie à `--X` : le sombre
  est inchangé ;
- `--X-tint` — fond teinté chromatique du ton.

### 3.1 Trio canonique fond / texte / bordure

Chaque famille sémantique expose un trio explicite. Les couleurs de texte sont
AA (≥ 4.5:1) **sur blanc, sur le canevas `#F6F9FC` et sur leur propre fond
teinté**. Le vert succès suit la famille « Success Green » de Stripe
(`#15BE53` en aplat graphique, fond et bordure teintés — `docs/design/stripe.md`
§2) ; le rouge erreur suit l’« Error Red » d’Airbnb (`#C13515`).

| Famille | Fond clair | Texte foncé | Bordure | AA / blanc | AA / canevas | AA / fond |
|---|---:|---:|---:|---:|---:|---:|
| Succès | `--success-bg` `#DEF6E7` | `--success-text` `#0A7D4E` | `--success-border` `#A1E5BA` | 5.18 | 4.90 | 4.55 |
| Alerte | `--warning-bg` `#FFF8E1` | `--warning-text` `#8A5A00` | `--warning-border` `#FFE29A` | 5.93 | 5.61 | 5.58 |
| Erreur | `--danger-bg` `#FDEDEB` | `--danger-text` `#C13515` | `--danger-border` `#F5C7C1` | 5.54 | 5.25 | 4.88 |
| Info | `--info-bg` `#E6F7F4` | `--info-text` `#0F766E` | `--info-border` `#A9E3DB` | 5.10 | 4.60 | 4.92 |

Ces quatre familles servent **uniquement aux statuts**. Le rouge de marque n’est
jamais un statut, et un statut n’est jamais la couleur de marque.

| Rôle | Token texte (clair) | Aplat vif (clair) | Signification stable |
|---|---:|---:|---|
| Succès / vert | `--success` `#0A7D4E` | `--success-strong` `#15BE53` | disponible, confirmé, terminé, actif positif, paiement réussi, contrat signé |
| Attention / ambre | `--warning` `#8A5A00` | `--warning-strong` `#F5B301` | urgent, échéance proche, en attente, action bientôt requise |
| Danger / rouge | `--destructive` `#C13515` | `--destructive-strong` `#E04334` | erreur, retard, impayé, indisponibilité, blacklist, action destructive |
| Information / sarcelle | `--info` `#0F766E` | `--info-strong` `#14B8A6` | réservation, nouvelle information, location en cours, planification |
| Neutre / gris | `--neutral-status` `#5F6F88` | `--neutral-strong` `#8794A8` | annulé, archivé, secondaire, sans priorité |
| Administratif / violet | `--admin` / `--violet` `#7C3AED` | `--violet-strong` `#8B5CF6` | obligation réglementaire seulement (vignette, assurance, CT) |
| Paiement / teal | `--teal` `#0D7C73` | `--teal-strong` `#0E968C` | repère de paiement lorsqu’un accent complémentaire est nécessaire |

### Flotte automobile

| Statut véhicule | Ton |
|---|---|
| Disponible | `success` / vert |
| Loué | `info` / sarcelle |
| Réservé | `info` / sarcelle |
| En maintenance | `warning` / ambre |
| Hors service / indisponible | `danger` / rouge |

### Réservations et paiements

| Statut | Ton |
|---|---|
| Confirmée, terminée, payée | `success` |
| En attente, paiement partiel, signature attendue | `warning` |
| En cours / nouvelle réservation | `info` |
| Annulée | `neutral` |
| No-show, impayée | `danger` |

### Maintenance et échéances

Le type de maintenance (mécanique, service, administratif) ne porte pas la
sévérité ; l’échéance la porte. `urgencyClass()` applique la même règle dans la
flotte, le dashboard et les fiches :

| Échéance | Ton | Libellé attendu |
|---|---|---|
| Date dépassée | `danger` | En retard |
| Aujourd’hui à J+7 | `warning` | Urgent / bientôt à traiter |
| J+8 à J+30 | `info` | À venir |
| Au-delà de J+30 ou sans date | `neutral` | Planifiée / secondaire |
| Intervention terminée | `success` | Terminée |
| Intervention annulée | `neutral` | Annulée |

Un retour en retard et un retour imminent sont également séparés : danger pour
le premier, ambre pour le second.

---

## 4. Données, revenus et graphiques

Les séries de données sont distinctes uniquement lorsqu’elles représentent des
mesures ou catégories différentes. Elles ne recyclent ni le navy de marque ni
le rouge danger simplement pour décorer un graphique.

Une part de donut ou une aire n’est jamais du texte : la palette data est donc
franche en clair comme en sombre, les six séries partageant la même luminosité
pour rester distinguables entre elles.

| Série | Token clair | Fonction |
|---|---:|---|
| 1 | `--chart-1` `#2F6BED` | première série / revenu HT |
| 2 | `--chart-2` `#0FA196` | deuxième série / catégorie distincte |
| 3 | `--chart-3` `#16A34A` | troisième série / catégorie distincte |
| 4 | `--chart-4` `#F5B301` | quatrième série / catégorie distincte |
| 5 | `--chart-5` `#8B5CF6` | cinquième série / TVA ou catégorie distincte |
| 6 | `--chart-6` `#94A3B8` | sixième série / catégorie distincte |
| Positif | `--chart-positive` | tendance positive = vert succès |
| Négatif | `--chart-negative` | tendance négative = rouge danger |

`CATEGORY_COLORS` dans `src/lib/constants.ts` garde une couleur stable par
catégorie d’un écran à l’autre. Les revenus n’emploient pas le navy de marque :
une baisse est explicitement danger, une hausse explicitement succès.

---

## 5. Hiérarchie avant couleur

| Niveau | Classe | Rôle |
|---|---|---|
| N1 | `.h-title` | titre de page |
| N1b | `.h-subtitle` | contexte de page |
| N2 | `.h-data-1` | donnée principale |
| N3 | `.h-data-2` | donnée secondaire |
| N4 | `.h-meta` | date, contexte, métadonnée |
| N5 | `.status-chip.h-badge` | statut sémantique |
| N6 | `.h-ref`, `.plate-chip` | référence discrète |

Les montants utilisent `.h-amount-*` et les valeurs tabulaires. Un montant ou
un titre important reste lisible en niveaux de gris ; une couleur ne remplace
jamais son poids ni sa taille.

---

## 6. États d’interaction et accessibilité

- **Hover** : le CTA marque s’assombrit avec `--brand-hover`; les surfaces
  secondaires utilisent `--accent`; les actions destructives restent danger.
- **Focus** : `--ring` est le navy de marque, visible avec un offset sur les
  cartes et le fond chaud.
- **Disabled** : opacity et curseur désactivé sont appliqués par les primitives
  UI ; aucun nouvel état coloré ambigu n’est créé.
- **Contraste** : les badges utilisent un texte sémantique soutenu sur une teinte
  claire, les CTA emploient un premier plan blanc, et les métadonnées restent
  sur `--muted-foreground` (pierre `#78716C`, AA sur blanc **et** sur le
  canevas chaud).
- **Libellés de colonnes** : posés en `stone-400` (repère discret). Sous
  `prefers-contrast: more` (et en contrastes forcés), ils repassent
  automatiquement au palier AA `--text-subtitle`.
- **Mobile** : la barre basse, les drawers et les feuilles utilisent les mêmes
  tokens `card`, `background`, `border` et `input`; le fond chaud ne change pas
  selon la largeur de l’écran.

---

## 7. Fichiers à utiliser

| Fichier | Responsabilité |
|---|---|
| `src/app/globals.css` | tous les tokens, thèmes, tons, focus, surfaces et ombres |
| `src/lib/constants.ts` | mapping des statuts métier vers `tone-*` |
| `src/lib/format.ts` | mapping unique des échéances via `urgencyClass()` |
| `src/components/shared/badges.tsx` | badges réutilisables de statut et de maintenance |
| `src/components/shared/icon-tile.tsx` | tuiles et indicateurs sémantiques |
| `src/components/ui/button.tsx` | variantes marque, neutre et destructive |

Pour ajouter une page : employer ces tokens/classes et enrichir la grammaire
centrale seulement si un nouveau rôle métier réel l’exige. Ne jamais ajouter une
couleur locale pour différencier un écran.

---

## Système d'icônes — `<AppIcon />`

> Toutes les icônes de l'application web passent par un composant unique.
> Aucune vue n'importe `lucide-react` et aucune couleur d'icône n'est écrite
> ailleurs que dans `src/lib/icon-tokens.ts`.

### Fichiers

| Fichier | Rôle |
|---|---|
| `src/lib/icon-tokens.ts` | **source unique** : les 6 tons (couleur + fond de pastille), les 4 tailles, l'épaisseur de trait |
| `src/components/shared/icon-registry.ts` | table `concept → pictogramme` — **seul fichier qui importe `lucide-react`** |
| `src/components/shared/app-icon.tsx` | `<AppIcon />` et `<AppIconPill />` |
| `src/components/shared/icon-tile.tsx` | `IconTile` / `IndicatorIcon` — alias historiques qui délèguent à `<AppIconPill />` / `<AppIcon />` |

### API

```tsx
<AppIcon name="maintenance" tone="warning" size="md" />
<AppIcon name="menu" tone="neutral" hoverTone="brand" size="md" />   // menu au repos / survol
<AppIconPill name="reservation" tone="info" pill="lg" />              // pastille 40 px
<AppIcon name="delete" label="Supprimer" />                           // icône porteuse de sens
```

- **Trait** : `1.75` pour toutes les icônes, sans exception.
- **Peinture** : toujours `currentColor` ; la couleur vient de `--ai-fg`
  (posée en ligne par `toneStyle()`), jamais d'une classe `text-*`.
- **Tailles** : `sm` 16 · `md` 20 · `lg` 24 · `xl` 32. Aucun autre diamètre.
- **Pastilles** : `sm` 36 · `md` 38 · `lg` 40 px.
- **Accessibilité** : `aria-hidden` par défaut ; ajouter `label` rend l'icône
  annoncée (`role="img"`). Zone tactile ≥ 40 px sur mobile
  (`Button size="icon"` → `size-10 sm:size-9`, utilitaire `.icon-touch`).

### Les 6 tons

| Ton | Icône | Pastille | Usage |
|---|---|---|---|
| `neutral` | `#6B7688` | — | menu au repos, icônes secondaires |
| `brand` | `#D90429` | `#FFF1F2` | menu actif, survol, actions principales |
| `success` | `#1E8E5A` | `#E8F7EF` | terminé, disponible, payé |
| `warning` | `#8A5A00` | `#FFF8E1` | en attente, échéance proche, en cours |
| `info` | `#0F766E` | `#E6F7F4` | planifié, loué, information |
| `danger` | `#C62828` | `#FDECEC` | erreur, retard, réparation, impayé |

`current` (ton par défaut) fait hériter l'icône de la couleur du texte : c'est
le comportement attendu **dans les boutons et les liens**.

Les anciens noms de tons (`amber`, `teal`, `violet`, `admin`, `destructive`…)
sont normalisés par `resolveTone()` vers l'un des six tons ci-dessus.

### Ajouter une icône

1. Importer le pictogramme dans `icon-registry.ts` et lui donner un **nom de
   concept** (pas un nom de dessin) : `maintenance`, pas `wrench`.
2. L'utiliser via `<AppIcon name="…" />`.

Un même concept ne doit avoir qu'une seule entrée : si « réparation » et
« maintenance » partagent la clé à molette, les deux pointent sur
`maintenance`.
