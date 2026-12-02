# AHMED RED CARS — Système de couleurs du dashboard

> **Référence produit : la section Sinistres.** Toute évolution des autres
> modules doit reprendre sa hiérarchie, ses surfaces, ses contrôles et sa
> densité, sans modifier le module Sinistres lui-même. Le relevé opérationnel
> de cette référence se trouve dans [`docs/SINISTRES-REFERENCE.md`](docs/SINISTRES-REFERENCE.md).

> Une couleur possède un rôle fonctionnel constant. La hiérarchie de lecture est
> d’abord portée par la typographie, l’espacement et le poids ; la couleur vient
> uniquement compléter le sens d’une information, d’un statut ou d’une action.

La source de vérité technique est le couple `src/app/tokens.css` +
`src/app/globals.css` (vérifié automatiquement par `tests/color-system.test.ts`
et `tests/mobile-design-system.test.ts`) : les tokens de `:root` (clair) et
`.dark` (sombre) sont exposés à Tailwind via `@theme inline`. Aucune page du
dashboard ne définit sa propre palette.

> **Direction actuelle — « PLEIN JOUR » (refonte du tableau de bord, déc. 2026,
> phases 1–8 + nettoyage final des tokens).** Blanc pur, encre, grenat ; structure
> inchangée ; polices auto-hébergées Archivo (display, Expanded pour le H1,
> largeur régulière pour les chiffres) + Inter (UI) + « Plex Cockpit Arabic »
> + « Plex Mono » (plaques, références). Le bloc ci-dessous (« PREMIUM CLARITY /
> LE REGISTRE ») est conservé à titre d'archive : ses valeurs sont remplacées
> partout où elles contredisent `tokens.css`.
>
> **Système canonique `--ds-*` (`tokens.css`).** Couches : **§ 0** primitifs
> (11 familles × 11 paliers OKLCH 50–950 — neutral, brand, danger, amber,
> success, forest, info, reserved, slate, orange, teal — jamais consommés
> directement par un composant) ; **§ 1** rôles clairs ; **§ 2** rôles sombres ;
> **§ 3** alias dépréciés `--ck-*` (voir ci-dessous) ; **§ 4** `@theme inline`
> (utilitaires `bg-*` / `text-*` / `border-*`) ; **§ 5** primitifs de composants
> (règles `.ck-*`). Le code neuf n'utilise que des noms `--ds-*`.
>
> - **Clair** : canevas / surface / élevé `#FFFFFF`, creux `--ds-neutral-100`
>   `#F1F3F6`, filet `#E8EAED`, encre `#101828` (17,75:1 sur blanc), texte
>   `--ds-neutral-700` (10,12:1), muted `#475467` (7,69:1), subtle `#667085`
>   (4,97:1). Marque grenat `#8E1B2B` (600, blanc 8,97:1), texte marque
>   `#7A1624` en clair / `#F4A5AE` en sombre.
> - **Sombre** : canevas `#0C0E12`, surface `#14181F`, élevé `#171C25`, encre
>   `#F2F4F7` (17,53:1 sur canevas), texte `#CBD3DE`, muted `#98A2B3`,
>   subtle `#8A95A5` (6,23:1). Marque `#C22E42` (blanc 5,58:1).
> - **Rôles sémantiques** : danger `#B42318`, attention texte `#B54708` /
>   aplat `#F5A524`, succès `#067647`, forêt `#0E3B2E` (Disponible), info
>   `#175CD3` (Loué), réservé violet `#6D28D9` / `#7C3AED` (**Réservée =
>   violet partout**, mappage unique par id de statut), ardoise, orange,
>   sarcelle.
> - **Portes de contraste** : les rôles de texte sont au palier 700 (ou via
>   les tokens `*-ink` dédiés), tous ≥ 4,5:1 ; le palier 500 est réservé aux
>   aplats et aux graphiques, jamais au texte. Le blanc sur aplats vifs
>   échoue (ambre 2,15, vert 2,54, bleu 3,68, violet 4,23, orange 3,56) —
>   les tokens `*-solid` utilisent donc des teintes sombres (`#067647`,
>   `#175CD3`, `#6D28D9`, `#C2410C`, `#B42318`, toutes ≥ 5:1 avec blanc).
>   Exception ordonnée, non re-jugée ici : glyphes blancs sur tuiles iOS
>   pleines (rouge 3,55, orange 2,20), décoratifs uniquement.
>
> **`--ck-*` : dépréciés mais vivants.** Nettoyage final 2026-12-02 :
> **155 alias à usage nul prouvé ont été retirés** (audit + fermeture
> transitive sur les règles § 5 et les utilitaires `@theme` réellement
> employés — voir `_tools/redesign-fresh/cleanup-verdicts.json`) ; il reste
> **102 alias vivants** (1 159 références hors `tokens.css` : 54 utilisés
> directement dans `src/` / `tests/`, 48 via les règles § 5 ou les utilitaires
> `@theme`), consommés par les 13 autres onglets, les règles § 5 et les
> utilitaires employés. Ne rien ajouter en `--ck-*` ; le code neuf utilise
> `--ds-*`. La suppression n'a changé aucun pixel (vérifié par captures
> avant/après 1920/1440 clair + 1920 sombre, diff 0 % hors correctif
> ci-dessous).
>
> **Décisions de contraste (nettoyage final 2026-12-02).**
> - **Tuile d'avertissement** : `--ds-on-warning` sombre vaut désormais
>   `#101828` (8,70:1 sur l'aplat ambre `#F5A524`, comme en clair) — avant,
>   `var(--ds-ink)` valait `#F2F4F7` en sombre, soit **1,85:1, échec AA**
>   (rapport phase 4). Contexte unique (glyphe/texte sur aplat ambre vif :
>   tuiles Activité, boutons Maintenance/Réservations/Calendrier, page
>   design-system) — aucun découpage du token n'a été nécessaire.
> - **Anneau de focus : il reste encre, par décision du coordinateur.**
>   `--ds-focus` = `var(--ds-ink)` en clair / `#ECB2BA` en sombre, anneau
>   2 px + offset 2 px, vérifié visible dans les deux thèmes sur toutes
>   les phases 1–8. Passer au grenat serait un changement de design pour
>   Danvers : ne pas toucher à la règle globale de focus.
>
> **Navigation (nettoyage final 2026-12-02).** `--ds-nav-badge` est renommé
> `--ds-nav-tile` : le token habille le fond de la tuile d'icône inactive
> (28 px), jamais un badge. Les valeurs sombres ardoise (`#262B35`…) sont
> retirées (usage nul) — la sidebar sombre est la surface canonique
> `#14181F` ; restent en sombre les rôles employés : texte `#E7EAEF`,
> muted `#AEB4BE`, subtle `#9AA3B2` (règles `.dark .ck-nav`), focus
> `#FFFFFF`, tuile blanc 12 %. Côté composants : `PlateBadge` est migré en
> `ds-*` (couleurs + typographie ; `rounded-ck-sm` conservé — aucun rayon
> `ds-*` de 6 px, et le rayon n'est ni couleur ni typographie, précédent
> `EmptyState` phase 8) ; la piste `bg-ck-sunken` de `StackedBar` est
> conservée (`--ck-sunken` reste vivant) ; l'export inutilisé
> `AGING_TIER_TEXT` est supprimé.
>
> **Direction précédente — « PREMIUM CLARITY / LE REGISTRE » (`tokens.css` + § 0 ci-dessous).**
> Les anciennes directions **chaude** (`#F9F8F6`), **froide bleutée** (`#F2F5FA`)
> et **bleu électrique / rouge vif** (`#2563EB` / `#D90429` — §§ 1–2 historiques
> conservées plus bas à titre d’archive) ont été **remplacées** lors de la refonte
> unifiée :
> - **Canevas & surfaces (clair)** : canevas `--ck-bg` / `--surface-canvas` **`#F7F8FA`**,
>   cartes et sidebar **`#FFFFFF`**, surfaces creusées `#F1F3F6`, filets 1 px `#E5E8ED`
>   (fort `#D4D9E1`), encre `#12151B` → `#3A4250` → `#4E5765` → `#656E7C` (tous ≥ 4,5:1 AA).
> - **Thème sombre (graphite)** : canevas `#06080B`, surface `#0E1117`, élevé `#141922`,
>   sidebar ardoise `#262B35`, filets `#1F2632`, encre `#EEF1F5`.
> - **Marque unique** : bordeaux AHMED **`#8E1B2B`** (survol `#7A1624`, actif `#65121E`,
>   lavis `#FBF3F4`, CTA sombre `#A9374B`), distinct du rouge de danger **`#B42318`**.
>   L’accent d’interaction courant (focus, sélection neutre) est l’**encre** (`#12151B` / `#EEF1F5`),
>   sans bleu décoratif (`#2563EB` et `#D90429` sont bannis par `tests/color-system.test.ts`).
> - **Typographie auto-hébergée** : `"Plex Cockpit"`, `"Plex Cockpit Arabic"` et `"Plex Mono"`,
>   avec `tabular-nums` sur tous les montants, compteurs, dates et plaques (`.ck-num`, `.ck-plate`).
> - **Les §§ 3 à 6** (rôles sémantiques, types d’information, statuts métier, règles
>   anti-bruit) restent pleinement en vigueur.

---

## 0. Addendum — référence « Cars » (nov. 2026)

> Redesign piloté par les deux captures fournies (tableau de bord automobile
> « Cars » + tableau de bord « LawBridge »), transposé à la gestion de flotte
> locative. Le **contenu** métier et les modules sont inchangés ; seule la
> **composition** et la **coque** changent.

**Coque (clair).** La sidebar est **BLANCHE** (`--ck-nav-bg: #FFFFFF`, filet
`--ck-nav-line: #E5E8ED`), insérée dans une **feuille blanche** aux angles
16 px (`rounded-ck-xl`, `sm:border`, `shadow-ck-2`) posée sur un canevas gris
très clair (`--ck-sunken`) avec gouttière dès `sm` (`p-2` → `lg:p-3` →
`xl:p-4`). Sous `sm` l'app reste plein écran. Textes : ink → muted `#4E5765`
→ subtle `#656E7C`. L'actif est une **pastille bordeaux pleine** (texte et
icône blancs, `--ck-nav-active`), le survol un lavis `#F7F8FA`. Les icônes de
navigation sont **monochromes** ; le seul volume coloré de la sidebar est la
pastille active et le verrou de marque. Le thème sombre conserve la sidebar
ardoise historique (`--ck-n-800`).

**Tableau de bord.** Deux blocs repris des références :
(1) « **Véhicules disponibles** » — barre de filtres unique en cellules à
filets (Catégorie · Carburant · Boîte · Trier) + grille de cartes photo
(photo centrée sur lavis `--ck-sunken`, nom, ligne année/carburant/boîte,
tarif MAD/jour, pastille « Disponible ») alimentée par
`GET /api/vehicles?status=available` — **aucune donnée inventée** ;
(2) « **Activité récente** » en colonne secondaire 4/12 — onglets
Retours/Départs (source identique à l'ancien panneau « Le jour même »),
heure + horizon, véhicule, plaque, client, statut et solde.
L'ancien panneau pleine largeur « Le jour même » est supprimé (son contenu
vit dans la colonne secondaire). Le reste est inchangé : en-tête (titre +
salutation + CTA), bande « Vue d'ensemble » (5 KPI), « À traiter maintenant »,
recouvrement, planning 7 jours, notices.

**Non négociable.** Les tokens épinglés par `tests/color-system.test.ts`
(`--surface-canvas #F7F8FA`, `--radius-card .75rem`, marque `#8E1B2B`, …) sont
conservés ; le rouge de marque est la SEULE accentuation (les prix utilisent
`--ck-brand-ink`). Aucun dégradé, aucun verre, aucune couleur décorative.

---

## 1. Surfaces et texte (thème clair)

### 1.1 Échelle de neutres — 10 niveaux

Tous les gris du thème clair descendent d’une seule échelle **neutre pure**
(sans dominante) : c’est elle qui donne le rendu « blanc minimal premium ».
Le niveau le plus foncé est `#171717` : **aucun noir pur (#000)** dans
l’interface, et **aucune dominante bleutée** dans les gris.

Le canevas étant désormais **blanc pur**, la colonne « contraste / canevas »
est identique à « contraste / blanc » ; la colonne « / #F5F5F5 » donne le ratio
sur les surfaces secondaires.

| Token | Valeur | Contraste / blanc | Contraste / #F5F5F5 | Usage |
|---|---:|---:|---:|---|
| `--neutral-50` | `#FFFFFF` | 1.00 | 1.09 | surface pure — canevas, cartes, en-tête, barre latérale |
| `--neutral-100` | `#FFFFFF` | 1.00 | 1.09 | canevas (les 60 %) — **blanc pur** |
| `--neutral-200` | `#F5F5F5` | 1.09 | 1.00 | surfaces secondaires, piste d’onglets, survol |
| `--neutral-300` | `#E5E5E5` | 1.26 | 1.16 | filets et séparateurs (`--border`, `--th-line`) |
| `--neutral-400` | `#D4D4D4` | 1.48 | 1.36 | contours de champs (`--th-line-strong`) |
| `--neutral-500` | `#A3A3A3` | 2.52 | 2.31 | texte désactivé, libellés de colonnes (décoratif) |
| `--neutral-600` | `#737373` | **4.74** | **4.35** | infos secondaires (références, horodatages) — AA sur blanc |
| `--neutral-700` | `#525252` | **7.81** | **7.17** | sous-titres, métadonnées principales — AA partout |
| `--neutral-800` | `#404040` | **10.37** | **9.51** | texte courant, données, texte des plaques neutres |
| `--neutral-900` | `#171717` | **17.93** | **16.44** | titres, chiffres clés |

| Couple | Ratio |
|---|---:|
| plaque neutre `#404040` sur `#EFEFEF` | 9,02:1 |
| chip actif `#1D4ED8` sur `#E8F0FE` | 5,85:1 |
| texte blanc sur CTA `#D90429` / survol `#B8001F` | 5,25:1 / 6,87:1 |

> `--text-faint` (`#737373`) est **AA sur blanc** (4,74:1) mais descend à 4,35:1
> sur les surfaces secondaires `#F5F5F5` : il reste donc réservé aux
> informations non essentielles (références, horodatages) posées sur le blanc,
> et les libellés qui vivent sur `#F5F5F5` utilisent `--text-subtitle`
> (`#525252`, 7,17:1). Sur mobile, le bloc `@media (max-width: 1023.98px)`
> remonte de toute façon `--text-faint` à `#404040` (10,37:1) et
> `--text-disabled` à `#737373` (4,74:1).

### 1.2 Surfaces (règle 60-30-10)

| Rôle | Token | Valeur claire | Part |
|---|---|---:|---|
| Background général (body, main) | `--background` / `--paper` / `--th-app` | `#FFFFFF` | **60 %** canevas blanc |
| Carte / en-tête / tableau | `--card` / `--surface` / `--th-surface` | `#FFFFFF` | **30 %** — même blanc, détaché par le filet |
| Surface surélevée (menus, dialogues) | `--surface-raised` / `--th-raised` | `#FFFFFF` | + ombre `lg` |
| Surface secondaire (champs, zones creusées) | `--surface-secondary` / `--paper-deep` | `#F5F5F5` | support |
| Survol / piste d’onglets | `--surface-hover` / `--th-hover` | `#F5F5F5` | un cran sous le blanc |
| Bordure de surface | `--border` / `--th-line` | `#E5E5E5` | filet 1 px |
| Bordure de champ / forte | `--th-line-strong` | `#D4D4D4` | contrôles, boutons secondaires |
| Plaque / pastille neutre | `--th-plate-bg` / `--neutral-tint` | `#EFEFEF` | reste visible sur une ligne survolée |
| Voile de modale | `--overlay` | `--neutral-900` à 55 % | jamais `#000` |

**Cartes** : `bg-surface` + `border border-th-line` + `shadow-xs` (token
`--elevation-xs`, `0 1px 2px rgba(23,23,23,0.06)`) — c’est le trio **fond blanc
+ filet + ombre de contact** qui détache les cartes du canevas, **puisque le
canevas est blanc lui aussi** (l’écart de ton ne peut plus rien porter).
**En-tête mobile** : la barre ET le bloc titre sont posés sur `bg-th-surface`
avec un filet bas `border-b border-th-line`.
**Barre latérale (clair)** : surface blanche `--sidebar` `#FFFFFF`, filet
`--sidebar-border` `#E5E5E5`, libellés `#737373`, entrée active en aplat de
marque `#2563EB` (texte blanc 5,1:1), survol `#F5F5F5`. Le thème sombre garde
sa barre historique `#080D18`.

La profondeur provient du filet `--th-line` et de l’**ombre de contact**
`0 1px 2px rgba(23,23,23,0.06)` (paliers `2xs`/`xs`/`sm`), teintée encre neutre
`#171717` — jamais de noir pur. Les paliers `md`/`lg` (survol, menus) élargissent
la portée de la même teinte. **Le thème sombre conserve son élévation
historique** (aucune ombre, paliers de ton). Les ombres, focus, états hover et
surfaces de saisie sont définis par tokens dans `globals.css`.

### 1.3 Hiérarchie de texte — 5 niveaux

| Rôle | Token | Valeur | Contraste / blanc | Contraste / #F5F5F5 |
|---|---|---:|---:|---:|
| Titre | `--text-title` | `--neutral-900` `#171717` | 17.93:1 | 16.44:1 |
| Sous-titre | `--text-subtitle` | `--neutral-700` `#525252` | 7.81:1 | **7.17:1** |
| Texte normal | `--text-body` | `--neutral-800` `#404040` | 10.37:1 | 9.51:1 |
| Infos secondaires | `--text-faint` | `--neutral-600` `#737373` | **4.74:1** | 4.35:1 |
| Désactivé | `--text-disabled` | `--neutral-500` `#A3A3A3` | décoratif | décoratif |

Les alias historiques `--ink`, `--ink-soft`, `--ink-mute` et
`--muted-foreground` pointent vers ces cinq niveaux.

**Règles de lisibilité (thème clair — obligatoires) :**

- **Titres de page** : 28 px, `font-bold`, `text-ink`. **Titres de ligne** :
  `font-semibold text-ink`. **Sous-titres** : 15 px `text-muted`.
- **Aucun texte important en `text-faint`** : `--text-faint` est réservé aux
  infos secondaires (références, horodatages — classe `.h-ref`).
- **Taille minimale 13 px** pour toute information utile (`.h-meta` passe à
  13 px en clair ; le thème sombre conserve 12 px). Les libellés de navigation
  de la barre du bas (11 px, icône + libellé) restent un motif mobile standard.
- **Contraste ≥ 4,5:1** pour tout texte sur le canevas ET sur les surfaces ;
  **≥ 3:1** pour les icônes sur leur fond et pour l’indicateur de focus.
  Les bordures de champs suivent `--th-line-strong` (`#D4D4D4`) : l’affordance
  est garantie par le focus `--brand` (≥ 3:1).
- Le thème sombre conserve les tailles historiques (13/12 px) via les variables
  `--fs-subtitle` / `--fs-meta` redéfinies dans `.dark`.

**Libellés de colonnes** (tableaux, calendrier, groupes de navigation) :
`--neutral-500`, 11 px, majuscules, interlettrage large — repère décoratif ;
sous `prefers-contrast: more`, il remonte automatiquement à `--text-subtitle`
(AA) — cf. §6.

---

## 2. Marque — BLEU `#2563EB` (aplats) · `#1D4ED8` (texte et onglets)

Le navy « Midnight Navy » `#0F2342` n’est plus la couleur d’action : les
boutons principaux, l’état actif de la navigation et les badges de marque
utilisent le **bleu `#2563EB`** (blanc 5,1:1 — AA), et les **liens, textes et
onglets actifs** utilisent `#1D4ED8` (6,7:1 sur blanc). La **barre latérale est
désormais blanche** (thème clair) ; la carte « Revenus du mois » et la bannière
desktop conservent leur dégradé navy d’identité (`#0B1F4D → #14307F`) —
inchangés par décision.

Le **rouge de marque « AHMED RED »** vit dans un token unique, `--brand-red`
(`#D90429`, survol `#B8001F`), utilisé par la variante `cta` de `Button`
(action n° 1 d’un écran), le monogramme de la barre latérale et le compteur
critique de maintenance. C’est le SEUL rouge de marque : il ne doit jamais
servir de statut (la famille `danger` remplit ce rôle).

| Token | Valeur | Rôle |
|---|---:|---|
| `--brand` (DEFAULT) | `#2563EB` | aplat : boutons principaux, actif de navigation, identité — blanc 5,1:1 |
| `--brand-text` | `#1D4ED8` | liens, onglets actifs, texte de marque — 6,7:1 sur blanc |
| `--brand-hover` | `#1D4ED8` | survol d’un aplat de marque (blanc 6,7:1) |
| `--brand-active` / `--brand-deep` | `#1E40AF` | pression / état actif (blanc 8,6:1) |
| `--brand-light` / `--brand-soft` / `--brand-bg` | `#E8F0FE` | fond léger : nav active, pastille, chip active |
| `--brand-border` | `#C7D9FB` | liseré de marque sur fond clair |
| `--brand-foreground` | `#FFFFFF` | texte posé sur un aplat de marque |
| `--brand-solid` / `-hover` / `-active` | `#2563EB` / `#1D4ED8` / `#1E40AF` | aplats porteurs de texte blanc |

**Boutons** : principal = `bg-brand text-white` (fini le navy presque noir) ;
secondaire = `bg-surface border border-th-line-strong text-ink`. Le bleu de
marque ne signifie **ni erreur, ni impayé, ni retard** : ces statuts gardent la
famille `danger` rouge (`#B91C1C`), sémantiquement distincte. Les actions
destructives utilisent `danger`, jamais `brand`.

**Thème sombre** (inchangé) : `--brand` = `#9EC0EA` (texte/icône),
`--th-brand` = `#2563EB`, `--brand-solid` = `#2E4F7E` (aplat porteur de texte
blanc, 8,28:1).

---

## 3. Grammaire sémantique

Les classes `.tone-*`, `StatusBadge`, `StatusChip`, `IconTile` et
`IndicatorIcon` consomment les mêmes tokens. Un badge associe toujours texte +
pastille ou icône : la couleur n’est jamais le seul signal.

Chaque famille existe sur **deux niveaux** :

- `--X` — niveau **texte** : contraste ≥ 4.5:1 sur blanc, sur le canevas *et*
  sur son fond teinté (AA) ;
- `--X-strong` — niveau **graphique** : teinte vive réservée aux aplats non
  textuels (pastilles, jauges, parts de donut). En thème sombre, `--X-strong`
  renvoie à `--X` : le sombre est inchangé ;
- `--X-tint` — fond teinté chromatique du ton.

### 3.1 Trio canonique fond / texte / bordure

Valeurs de la direction « clair net » (chaque texte est AA sur blanc, sur le
canevas BLANC `#FFFFFF` et sur son propre fond teinté) :

| Famille | Fond clair | Texte foncé | Bordure | AA / blanc | AA / canevas | AA / fond |
|---|---:|---:|---:|---:|---:|---:|
| Succès | `--success-bg` `#E3F5EC` | `--success-text` `#047857` | `#B2E3CB` | 5.49 | 4.99 | 4.84 |
| Alerte | `--warning-bg` `#FEF3C7` | `--warning-text` `#92400E` | `#FDE28A` | 7.09 | 6.44 | 6.37 |
| Erreur | `--danger-bg` `#FDECEC` | `--danger-text` `#B91C1C` | `#F6C9C9` | 5.87 | 5.34 | 5.67 |
| Info | `--info-bg` `#E8F0FE` | `--info-text` `#1D4ED8` | `#C6D9FB` | 6.70 | 6.09 | 5.85 |

Ces quatre familles servent **uniquement aux statuts**. Le bleu de marque n’est
jamais un statut, et un statut n’est jamais la couleur de marque. Les nouveaux
rôles `type-*` ci-dessous décrivent le **type d’information**, jamais son état :
ils ne remplacent donc pas les tons actuels success / warning / danger / info.

### 3.2 Types d’information — clair et sombre

Une même information garde son rôle partout. Chaque paire expose une encre
`fg` et une teinte `bg`; les valeurs sombres alpha sont compositées sur la
surface `#121826` (et également vérifiées sur le canevas sombre `#0B0F19`).
`tests/color-system.test.ts` valide exactement les tokens et les ratios : texte
≥ 4,5:1, icônes ≥ 3:1.

| Rôle | Clair `fg` sur `bg` | Contraste clair | Sombre `fg` sur `bg` | Contraste sombre* |
|---|---|---:|---|---:|
| `type-vehicle` | `#1D4ED8` sur `#E8F0FE` | 5,85:1 | `#7DA8FF` sur `rgba(59,130,246,0.16)` | 6,16:1 |
| `type-client` | `#6D28D9` sur `#F0EAFE` | 6,06:1 | `#C4B5FD` sur `rgba(139,92,246,0.16)` | 8,06:1 |
| `type-date` | `#4338CA` sur `#E8EAFD` | 6,63:1 | `#A5B4FC` sur `rgba(99,102,241,0.16)` | 7,49:1 |
| `type-money` | `#047857` sur `#E3F5EC` | 4,84:1 | `#6EE7B7` sur `rgba(16,185,129,0.15)` | 9,19:1 |
| `type-tool` | `#92400E` sur `#FEF3C7` | 6,37:1 | `#FCD34D` sur `rgba(245,158,11,0.15)` | 9,51:1 |
| `type-alert` | `#B91C1C` sur `#FDECEC` | 5,66:1 | `#FCA5A5` sur `rgba(239,68,68,0.15)` | 8,09:1 |
| `type-legal` | `#0E7490` sur `#E0F4F8` | 4,71:1 | `#67E8F9` sur `rgba(6,182,212,0.15)` | 9,57:1 |
| `type-doc` | `#525252` sur `#EFEFEF` | 6,80:1 | `#A3AEC2` sur `rgba(255,255,255,0.08)` | 6,38:1 |

*Ratio calculé sur la carte sombre `#121826`; le ratio sur le canevas est aussi
contrôlé par le test. L’icône reprend le `fg` du rôle et dépasse donc également
le minimum 3:1.

**Composants partagés** (`src/components/shared/semantic-colors.tsx`) :

- `TypeIcon` : tuile `rounded-lg` de 32 px (36 px dans un en-tête mobile), icône
  de 18 px, paire `type-*-fg` / `type-*-bg`.
- `Amount` : `neutral` = `text-ink`, `positive` = `type-money-fg`, `negative` =
  `type-alert-fg`, `muted` = `text-faint`; chiffres toujours tabulaires.
- `CountdownPill` : réutilise les couleurs de statut existantes — `success`
  au-delà de 48 h, `warning` jusqu’à 48 h, `danger` en retard. Il ne détourne
  pas les couleurs des rôles d’information `type-*`.
- `LinkAction` : liens d’action en `text-brand-text font-semibold` avec chevron.

**Correspondance page → type** (définie dans `PAGE_INFORMATION_TYPES`) :

| Page | Type |
|---|---|
| Dashboard | aucun |
| Flotte | `vehicle` |
| Réservations | `date` |
| Calendrier | `date` |
| Clients | `client` |
| Liste noire | `alert` |
| Factures | `money` |
| Maintenance | `tool` |
| Sinistres | `alert` |
| Infractions | `legal` |
| Déclarations préalables (Tasrih) | `legal` |
| Paramètres | `doc` |
| Audit | `doc` |

La tuile d’en-tête mobile est activée uniquement pour Dashboard, Réservations et
Flotte pendant le pilote (Dashboard reste sans tuile) ; les autres associations
sont consignées pour rester stables lors d’une application ultérieure.

| Rôle | Token texte (clair) | Aplat vif (clair) | Signification stable |
|---|---:|---:|---|
| Succès / vert | `--success` `#047857` | `--success-strong` `#15BE53` | disponible, confirmé, terminé, actif positif, paiement réussi, contrat signé |
| Attention / ambre | `--warning` `#92400E` | `--warning-strong` `#F5B301` | urgent, échéance proche, en attente, action bientôt requise |
| Danger / rouge | `--destructive` `#B91C1C` | `--destructive-strong` `#DC2626` | erreur, retard, impayé, indisponibilité, blacklist, action destructive |
| Information / bleu | `--info` `#1D4ED8` | `--info-strong` `#3B82F6` | réservation, nouvelle information, location en cours, planification |
| Neutre | `--neutral-status` `#404040` | `--neutral-strong` `#737373` | annulé, archivé, secondaire, sans priorité |
| Administratif / violet | `--admin` / `--violet` `#7C3AED` | `--violet-strong` `#8B5CF6` | obligation réglementaire seulement (vignette, assurance, CT) |
| Paiement / teal | `--teal` `#0D7C73` | `--teal-strong` `#0E968C` | repère de paiement lorsqu’un accent complémentaire est nécessaire |

**Plaques et pastilles neutres** (immatriculations, références, badges sans
sémantique) : fond `#EFEFEF`, texte `#404040`, `font-semibold` — tokens
`--th-plate-bg` / `--th-plate-text` (9,0:1). Le fond reste une marche sous
`--surface-hover` (`#F5F5F5`) pour que la pastille demeure visible sur une
ligne de tableau survolée. Le thème sombre conserve sa pastille teintée à
l’encre.

### 3.3 Chips, onglets et segmented control

- **Chips** : inactive = `bg-surface border-line text-ink` ; active =
  `--th-chip-active-bg` `#E8F0FE` / `--th-chip-active-text` `#1D4ED8` avec
  `ring-1 ring-brand/30` (la teinte du statut reste portée par le point).
- **Onglets / segmented control** : piste `bg-hover` `#F5F5F5` ; onglet actif =
  pastille `bg-surface`, `text-ink`, `font-semibold`, ombre légère ; inactifs
  `text-muted`. **L’onglet actif doit TOUJOURS être visible** — le segmented
  control de Réservations expose un segment par défaut (« Toutes ») pour qu’un
  état actif existe dès l’ouverture.

### Flotte automobile

| Statut véhicule | Ton |
|---|---|
| Disponible | `success` / vert |
| Loué | `info` / bleu |
| Réservé | `info` / bleu |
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
mesures ou catégories différentes. Elles ne recyclent ni le bleu de marque ni
le rouge danger simplement pour décorer un graphique. **La palette data est
inchangée** par la bascule « clair net ».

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
| 6 | `--chart-6` `#A8A29E` | sixième série / catégorie distincte |
| Positif | `--chart-positive` | tendance positive = vert succès |
| Négatif | `--chart-negative` | tendance négative = rouge danger |

`CATEGORY_COLORS` dans `src/lib/constants.ts` garde une couleur stable par
catégorie d’un écran à l’autre. Les revenus n’emploient pas le bleu de marque :
une baisse est explicitement danger, une hausse explicitement succès.

---

## 5. Hiérarchie avant couleur

| Niveau | Classe | Rôle |
|---|---|---|
| N1 | `.h-title` | titre de page — 28 px `font-bold` `text-ink` |
| N1b | `.h-subtitle` | contexte de page — 15 px `text-muted` (clair) |
| N2 | `.h-data-1` | donnée principale |
| N3 | `.h-data-2` | donnée secondaire |
| N4 | `.h-meta` | date, contexte, métadonnée — 13 px (clair), `text-muted` |
| N5 | `.status-chip.h-badge` | statut sémantique |
| N6 | `.h-ref`, `.plate-chip` | référence discrète (`text-faint` autorisé) |

Les montants utilisent `.h-amount-*` et les valeurs tabulaires. Un montant ou
un titre important reste lisible en niveaux de gris ; une couleur ne remplace
jamais son poids ni sa taille.

---

## 6. États d’interaction et accessibilité

- **Hover** : le CTA marque s’assombrit avec `--brand-hover`, le CTA rouge de
  marque avec `--brand-red-hover`. Toute surface claire survolée passe au
  **cran de survol du système**, `bg-th-hover` (= `--surface-hover` /
  `--surface-card-hover`) : `#F5F5F5` en clair, `#222B3F` en sombre. Canevas et
  cartes étant BLANCS tous les deux, un survol qui « éclaircit » (l’ancien
  `hover:bg-surface-card`) ne peint plus rien : **on descend d’un cran de ton,
  on ne monte jamais**. Les états `focus:`, `active:` et `data-[state=open]:`
  des menus, feuilles et pastilles suivent la même règle — et un élément déjà
  posé sur `#F5F5F5` (pastille de plaque, piste d’onglets) ne doit pas
  re-pointer sur `#F5F5F5`. Les actions destructives restent en `danger`.
- **Survol d’une ligne de tableau** : `hover:bg-th-hover` seul — la ligne
  blanche s’éclaire en gris perle, jamais de filet ou d’ombre supplémentaire.
- **Focus** : `--ring` est le bleu de marque `#2563EB` (≥ 3:1 sur les surfaces
  claires), visible avec un offset sur les cartes et le canevas.
- **Disabled** : opacity et curseur désactivé sont appliqués par les primitives
  UI ; aucun nouvel état coloré ambigu n’est créé.
- **Contraste** : les badges utilisent un texte sémantique soutenu sur une
  teinte claire, les CTA emploient un premier plan blanc, et les métadonnées
  principales sont posées sur `--muted-foreground` (`#737373` sur blanc,
  AA — et `--text-subtitle` `#525252` lorsqu’il s’agit de texte de lecture posé
  sur `--th-hover` `#F5F5F5`).
- **Libellés de colonnes** : posés en `--neutral-500` (repère discret). Sous
  `prefers-contrast: more` (et en contrastes forcés), ils repassent
  automatiquement au palier AA `--text-subtitle`.
- **Mobile** : la barre basse utilise une surface opaque `bg-th-surface` et
  `border-t border-th-line` afin que le contenu qui défile ne transparaisse pas.
  Drawers et feuilles utilisent les mêmes tokens `card`, `background`, `border`
  et `input`; le canevas ne change pas selon la largeur de l’écran.
  **En-tête mobile** : barre + bloc titre sur `bg-th-surface`, un seul filet bas
  `--th-line`; les chips et la recherche restent sur le canevas sans séparateur
  pleine largeur supplémentaire. Une tuile `TypeIcon` de 36 px à gauche du titre
  est réservée aux pages pilotes Réservations et Flotte (pas au Dashboard).

---

## 7. Fichiers à utiliser

| Fichier | Responsabilité |
|---|---|
| `src/app/globals.css` | tous les tokens, thèmes, tons, focus, surfaces et ombres |
| `src/lib/constants.ts` | mapping des statuts métier vers `tone-*` |
| `src/lib/format.ts` | mapping unique des échéances via `urgencyClass()` |
| `src/components/shared/badges.tsx` | badges réutilisables de statut et de maintenance |
| `src/components/shared/icon-tile.tsx` | tuiles et indicateurs sémantiques |
| `src/components/shared/semantic-colors.tsx` | `TypeIcon`, `Amount`, `CountdownPill`, `LinkAction` et mapping page → type |
| `src/components/ui/button.tsx` | variantes marque, neutre, destructive et **CTA rouge de marque** (`cta` → `--brand-red`) |
| `src/components/ui/card.tsx` | recette carte (surface + filet + ombre légère) |
| `src/components/ui/tabs.tsx` | piste `bg-hover` + onglet actif `bg-surface` |

Pour ajouter une page : employer ces tokens/classes et enrichir la grammaire
centrale seulement si un nouveau rôle métier réel l’exige. Ne jamais ajouter une
couleur locale pour différencier un écran.

---

## 8. Périmètre non thémé (exceptions assumées)

Ces éléments échappent volontairement à la palette d’interface et peuvent
conserver des valeurs propres :

| Élément | Raison |
|---|---|
| Barre latérale SOMBRE (`#080D18`), carte « Revenus du mois » et bannière desktop | identité navy `#0B1F4D → #14307F`, décision propriétaire — la barre latérale du thème CLAIR est blanche comme le reste des surfaces |
| Tableau de bord — cartes « verre » (`backdrop-filter` + fond translucide) | module validé par le propriétaire ; en clair la carte reprend le filet `--th-line` et l’ombre de contact `--elevation-xs`, le sombre garde son rendu translucide |
| Pastilles et barres de statut littérales (`#10B981`, `#F59E0B`, `#DC2626`, `#0A7D4E` et leurs variantes sombres `#34D399`, `#FBBF24`) | sémantique métier figée : ces teintes signalent un état (disponible, en attente, en retard) et ne doivent jamais être remplacées par un neutre |
| Logo et emblèmes de marques vehicles | assets de marque |
| Photos et voiles d’image (scrims `black/·`) | lisibilité sur la photo, jamais sur l’UI |
| Graphiques et frise (barres de statut, palette `--chart-*`) | palette data inchangée |
| Générateurs de PDF (`src/app/api/**/pdf`, `receipt`, `contract`, `pdf-base.ts`) | documents clients imprimés, palette d’impression fixe |
| Page de connexion | surface sombre autonome (déjà assombrie dans les deux thèmes) |
| Valeurs `dark:` chaudes (`#57534E`, `#44403C`, `#3b2600`…) | figent le rendu du thème sombre historique — le thème sombre n’est pas retouché par la direction BLANC MINIMAL |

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
- **Tailles AppIcon** : `sm` 16 · `md` 20 · `lg` 24 · `xl` 32. Le composant
  `TypeIcon` applique un pictogramme de 18 px, toujours dans une tuile de 32/36 px.
- **Pastilles AppIconPill** : `sm` 36 · `md` 38 · `lg` 40 px.
- **Accessibilité** : `aria-hidden` par défaut ; ajouter `label` rend l'icône
  annoncée (`role="img"`). Zone tactile ≥ 40 px sur mobile
  (`Button size="icon"` → `size-10 sm:size-9`, utilitaire `.icon-touch`).
- **Contraste** : chaque ton d’icône garde ≥ 3:1 sur son fond de pastille
  (vérifié par `tests/color-system.test.ts`).

### Les 6 tons (tokens `th-*`, valeurs claires)

| Ton | Icône | Pastille | Usage |
|---|---|---|---|
| `neutral` | `#737373` | — | menu au repos, icônes secondaires |
| `brand` | `#1D4ED8` | `#E8F0FE` | menu actif, survol, actions principales |
| `success` | `#1D4ED8` | `#E8F0FE` | terminé, disponible, payé |
| `warning` | `#1D4ED8` | `#E8F0FE` | en attente, échéance proche, en cours |
| `info` | `#1D4ED8` | `#E8F0FE` | planifié, loué, information |
| `danger` | `#B91C1C` | `#FDECEC` | erreur, retard, réparation, impayé |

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

---

## Système MOBILE Material / Apple — `< 1024 px`

> **Portée** : téléphone et tablette étroite uniquement. Tout le bloc vit dans
> `@media (max-width: 1023.98px)` à la fin de `src/app/globals.css` — **le
> rendu bureau (≥ 1024 px) est strictement inchangé**. Vérifié par
> `tests/mobile-design-system.test.ts`.

### 1. Échelle typographique unique — cinq pas, aucun autre

| Pas | Taille / interligne | Graisse | Rôles |
|---|---|---|---|
| Titre de page | **28 / 36** | 700 (gras) | `.h-title`, `h1`, `text-2xl…4xl`, `text-[26px]`, `text-[28px]` |
| Titre de carte | **20 / 28** | 600 (semi-gras) | `[data-slot="card-title"]`, `.h-data-1`, `text-lg`, `text-xl`, `.h-amount-lg/xl` |
| Texte | **16 / 24** | héritée | corps, `text-sm`, `text-base`, `text-[14…16px]`, `.h-data-2`, `.h-amount-md`, champs |
| Secondaire | **14 / 20** | héritée | `.h-subtitle`, `.h-meta`, `.h-amount-sm`, `text-xs`, `text-[9…13px]` |
| Petit | **12 / 16** | héritée | **étiquettes seulement** : `[data-slot="badge"]`, `.status-chip`, `.h-badge`, `.h-eyebrow`, `.h-ref`, `.drawer-label`, `[data-slot="table-head"]`, `.bottom-nav-label` |

- Le palier **petit (12 px) n'est jamais du texte de lecture** : la règle CSS
  liste les sélecteurs autorisés, et le test échoue si un autre sélecteur y
  entre. Le secondaire ne descend donc jamais sous 14 px (exigence ≥ 13 px).
- Les jetons historiques `--fs-*` sont ramenés sur ces cinq pas
  (`--fs-meta` / `--fs-subtitle` compris, thème sombre inclus) : aucune vue ne
  peut produire une taille hors échelle par accident.
- Les utilitaires `text-*` employés dans `src/` sont réécrits un par un
  (variantes `sm:` / `md:` / `max-lg:` / `dark:` incluses) — le test vérifie la
  couverture exhaustive à partir des sources.

### 2. Espacements — uniquement 4, 8, 12, 16, 24, 32 px

Chaque utilitaire de **marge, padding et gap** utilisé par l'application est
ramené sur le pas autorisé le plus proche (égalité arrondie vers le haut pour
ne jamais réduire une cible). Exemples : `mt-0.5` 2→4, `gap-1.5` 6→8, `p-2.5`
10→12, `py-3.5` 14→16, `p-5` 20→24, `pt-9` 36→32, `py-12` 48→32.

Deux familles restent **hors barème**, car ce sont des dégagements structurels
(et non des espacements de composition) :

| Exception | Rôle |
|---|---|
| `pt-[env(safe-area-inset-top,0px)]`, `.bottom-nav-safe` | zones sûres de l’en-tête et de la navigation inférieure |
| `pl-9`, `pl-10`, `ps-9`, `ps-10` | place de l'icône de recherche dans un champ |
| `pr-12`, `pr-14`, `pe-12` | place du bouton de fermeture d'une feuille |

### 3. Zones tactiles ≥ 48 px

- Boutons, liens, onglets, entrées de menu, options, champs, sélecteurs :
  `min-height: 48px` (plancher d'accessibilité, `!important` assumé).
- Boutons d'icône : carré 48 × 48 px (`.icon-touch` compris).
- Pistes segmentées (onglets, bascules) : la piste passe à 56 px pour que les
  segments gardent 48 px (padding 4 px).
- Un contrôle volontairement compact peut porter `data-compact="true"` : il
  conserve sa taille et c'est la rangée qui assure le dégagement.
- Les cases et interrupteurs gardent leur forme ; c'est leur **rangée**
  (`label` porteur, 48 px) qui devient la cible.

### 4. Contraste WCAG 2.2 AA (mobile)

| Rôle (thème clair) | Valeur mobile | Contraste |
|---|---|---|
| Gris de texte (faint) | `#404040` (au lieu de `#737373`, 4,74:1 sur blanc) | 10,37:1 blanc · 9,51:1 sur `#F5F5F5` |
| Sous-titres / métadonnées | `#525252` | 7,81:1 blanc · 7,17:1 sur `#F5F5F5` |
| Texte désactivé | `#737373` (au lieu de `#A3A3A3`, 2,52:1) | 4,74:1 |
| Titres de section du menu latéral | `#404040` sur la barre **blanche** | 10,37:1 |
| Thème sombre — `--th-faint` | `#98A5BB` | 7,7:1 canevas · 5,7:1 sur la surface de survol |
| Séparateurs `.text-n400` | `#404040` (au lieu de `#D4D4D4`, 1,48:1) | 10,37:1 blanc · 9,51:1 sur `#F5F5F5` |

Les couples texte/fond sont vérifiés **numériquement** par le test (≥ 4,5:1).

### 5. Police arabe de secours

`@fontsource-variable/noto-sans-arabic` est chargée dans `src/app/layout.tsx`
(subset arabe en `unicode-range`) et `--font-arabic` vaut
`"Noto Sans Arabic Variable"`. Sur mobile, la police est garantie dans **tous**
les contextes :

- les piles de base (`--font-sans`, `--font-mono`) la portent en repli ;
- `.fleet-ui` et `.reservations-ui` (Inter) la reçoivent en repli explicite ;
- en direction RTL (`[dir="rtl"]`, posé par `src/lib/i18n.tsx`), elle passe en
  tête de pile ;
- l'interlettrage latin est neutralisé sur les étiquettes arabes.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:ec5be2a525a3f1c4459b6af2d04bf5055f563977f7eb87df575c2a64855f596e -->

### 6. Flotte — liste, grille et fiche véhicule

La vue mobile s’ouvre sur **Liste** : miniature 16/9, plaque, statut, kilométrage, caractéristiques essentielles et tarif journalier TTC. La bascule **Cartes** utilise la même carte que la grille du bureau : photo compacte, badges de statut et de catégorie, identité, quatre caractéristiques, kilométrage, tarif et action Modifier. La grille comporte une à quatre colonnes selon la largeur. Le tableau du bureau reste disponible.

La fiche s’ouvre dans un dialogue centré, avec une largeur maximale de 768 px et une marge de sécurité sur téléphone. L’en-tête et les actions restent visibles pendant le défilement. Les onglets distinguent l’aperçu, les réservations et le calendrier, les documents et les tarifs. Maintenance ouvre le formulaire existant avec le véhicule présélectionné ; le changement immédiat de statut et la suppression sont accessibles dans le menu de la fiche.

La Flotte sert de référence : les espacements avancent par pas de 4 px et s’appuient sur les couleurs, rayons et contrôles Signature. La barre d’outils rassemble la recherche et les filtres ; le tableau rapproche l’identité, l’état, les caractéristiques et les chiffres. Les formulaires regroupent les champs par sujet et gardent leurs actions visibles pendant le défilement.

### 7. Défilement, tableaux et dialogues

La zone principale défile entre l’en-tête et le pied de page ou la navigation mobile. Les registres utilisent le défilement principal lorsque leur tableau tient en largeur, et une zone dédiée lorsqu’il doit déborder. Les en-têtes fixes font partie du même tableau que les lignes.

Les dialogues centrés s’adaptent à la tâche. Les fiches et formulaires longs utilisent un corps défilant entre le titre et les actions. Les feuilles mobiles de filtres et le menu de navigation restent accessibles séparément.

<!-- /coderabbit-ai-generated:v1 -->
