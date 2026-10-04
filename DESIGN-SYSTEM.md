# AHMED RED CARS — Système de couleurs du dashboard

> Une couleur possède un rôle fonctionnel constant. La hiérarchie de lecture est
> d’abord portée par la typographie, l’espacement et le poids ; la couleur vient
> uniquement compléter le sens d’une information, d’un statut ou d’une action.

La source de vérité est `src/app/globals.css` : les tokens de `:root` (clair)
et `.dark` (sombre) sont exposés à Tailwind via `@theme inline`. Aucune page du
dashboard ne définit sa propre palette.

---

## 1. Surfaces et texte

### 1.1 Échelle de neutres — 10 niveaux

Tous les gris du thème clair descendent d’une seule échelle, **légèrement
teintée vers le rouge de marque** (comme le « slate » de Stripe penche vers son
bleu). Le niveau le plus foncé est `#26211F` : **aucun noir pur (#000)** dans
l’interface.

| Token | Valeur | Contraste / blanc | Contraste / canevas | Usage |
|---|---:|---:|---:|---|
| `--neutral-50` | `#FAF9F8` | 1.05 | 1.06 | surface très subtile, proche du blanc |
| `--neutral-100` | `#F4F2F1` | 1.12 | 1.00 | canevas (les 60 %), surfaces secondaires, hover doux |
| `--neutral-200` | `#E9E6E4` | 1.24 | 1.11 | bordures, séparateurs |
| `--neutral-300` | `#D9D4D1` | 1.47 | 1.32 | contours de saisie, bordure de survol |
| `--neutral-400` | `#C6BFBC` | 1.81 | 1.63 | texte désactivé, grandes icônes d’état vide |
| `--neutral-500` | `#A39B98` | 2.73 | 2.44 | placeholders graphiques, icônes de détail |
| `--neutral-600` | `#756D6A` | **5.06** | **4.53** | texte atténué — AA sur blanc **et** sur le canevas |
| `--neutral-700` | `#5A5250` | **7.62** | **6.82** | sous-titres, libellés |
| `--neutral-800` | `#3A3432` | **12.23** | **10.96** | texte courant |
| `--neutral-900` | `#26211F` | **15.91** | **14.26** | titres, chiffres clés |

### 1.2 Surfaces (règle 60-30-10)

| Rôle | Token | Valeur claire | Part |
|---|---|---:|---|
| Background général | `--background` / `--paper` | `--neutral-100` `#F4F2F1` | **60 %** neutre |
| Barre latérale | `--sidebar` | `--paper` `#F4F2F1` | continuité du canevas |
| Carte principale / en-tête | `--card` / `--paper-raised` | `#FFFFFF` | **30 %** blanc |
| Surface secondaire | `--surface-secondary` / `--paper-deep` | `--neutral-100` `#F4F2F1` | support |
| Bordure | `--border` | `--neutral-200` `#E9E6E4` | filet 1 px |
| Contour de saisie | `--input` | `--neutral-300` `#D9D4D1` | contrôles |
| Voile de modale | `--overlay` | `--neutral-900` à 55 % | jamais `#000` |

### 1.3 Hiérarchie de texte — 5 niveaux

| Rôle | Token | Valeur | Contraste / blanc | Contraste / canevas |
|---|---|---:|---:|---:|
| Titre | `--text-title` | `--neutral-900` | 15.91:1 | 14.26:1 |
| Sous-titre | `--text-subtitle` | `--neutral-700` | 7.62:1 | 6.82:1 |
| Texte normal | `--text-body` | `--neutral-800` | 12.23:1 | 10.96:1 |
| Texte atténué | `--text-faint` | `--neutral-600` | 5.06:1 | **4.53:1** |
| Désactivé | `--text-disabled` | `--neutral-400` | décoratif | décoratif |

Les alias historiques `--ink`, `--ink-soft`, `--ink-mute` et
`--muted-foreground` pointent désormais vers ces cinq niveaux.

La profondeur provient d’abord de la juxtaposition du canevas `#F4F2F1` et des
cartes blanches (contraste de surface **1.12:1**). Les cartes emploient ensuite
`shadow-sm`, composé de deux couches courtes plutôt que d’un halo lourd ; le
thème sombre conserve son élévation historique. Les ombres, focus, états hover
et surfaces de saisie sont définis par tokens dans `globals.css`.

---

## 2. Rouge de marque — 5 nuances

Le rouge vient du site public (`site-public` : `--red: #AD302C`). C’est la
**seule** couleur d’accent de l’interface (les 10 % de la règle 60-30-10).

| Token | Valeur | Rôle |
|---|---:|---|
| `--brand-bg` | `#FCF2F0` | fond léger : navigation active, survol de menu, pastille de marque |
| `--brand-hover` | `#9A2724` | survol d’un aplat de marque |
| `--brand-base` / `--brand` | `#AD302C` | normal : CTA plein, liseré actif, identité |
| `--brand-active` / `--brand-deep` | `#7E1F1D` | pression / état actif |
| `--brand-text` | `#96241F` | texte et icônes de marque — 8.2:1 sur blanc |

Le rouge de marque ne signifie **ni erreur, ni impayé, ni maintenance en
retard, ni indisponibilité**. Les actions destructives utilisent `danger`, pas
`brand`.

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
AA (≥ 4.5:1) **sur blanc, sur le canevas `#F4F2F1` et sur leur propre fond
teinté**.

| Famille | Fond clair | Texte foncé | Bordure | AA / blanc | AA / canevas | AA / fond |
|---|---:|---:|---:|---:|---:|---:|
| Succès | `--success-bg` `#E8F6EF` | `--success-text` `#0A7D4E` | `--success-border` `#B9E2CD` | 5.18 | 4.64 | 4.65 |
| Alerte | `--warning-bg` `#FDF2E2` | `--warning-text` `#9A5B06` | `--warning-border` `#F2D9AB` | 5.42 | 4.86 | 4.90 |
| Erreur | `--danger-bg` `#FDEDEB` | `--danger-text` `#C2271C` | `--danger-border` `#F5C7C1` | 5.83 | 5.23 | 5.13 |
| Info | `--info-bg` `#EBF1FE` | `--info-text` `#1D4ED8` | `--info-border` `#C3D4FB` | 6.70 | 6.01 | 5.92 |

Ces quatre familles servent **uniquement aux statuts**. Le rouge de marque n’est
jamais un statut, et un statut n’est jamais la couleur de marque.

| Rôle | Token texte (clair) | Aplat vif (clair) | Signification stable |
|---|---:|---:|---|
| Succès / vert | `--success` `#0A7D4E` | `--success-strong` `#12A05C` | disponible, confirmé, terminé, actif positif, paiement réussi, contrat signé |
| Attention / ambre | `--warning` `#9A5B06` | `--warning-strong` `#C0760F` | urgent, échéance proche, en attente, action bientôt requise |
| Danger / rouge | `--destructive` `#C2271C` | `--destructive-strong` `#E04334` | erreur, retard, impayé, indisponibilité, blacklist, action destructive |
| Information / bleu | `--info` `#1D4ED8` | `--info-strong` `#3B82F6` | réservation, nouvelle information, location en cours, planification |
| Neutre / gris | `--neutral-status` `#756D6A` | `--neutral-strong` `#A39B98` | annulé, archivé, secondaire, sans priorité |
| Administratif / violet | `--admin` / `--violet` `#7C3AED` | `--violet-strong` `#8B5CF6` | obligation réglementaire seulement (vignette, assurance, CT) |
| Paiement / teal | `--teal` `#0D7C73` | `--teal-strong` `#0E968C` | repère de paiement lorsqu’un accent complémentaire est nécessaire |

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
mesures ou catégories différentes. Elles ne recyclent ni le rouge de marque ni
le rouge danger simplement pour décorer un graphique.

Une part de donut ou une aire n’est jamais du texte : la palette data est donc
franche en clair comme en sombre, les six séries partageant la même luminosité
pour rester distinguables entre elles.

| Série | Token clair | Fonction |
|---|---:|---|
| 1 | `--chart-1` `#2F6BED` | première série / revenu HT |
| 2 | `--chart-2` `#0FA196` | deuxième série / catégorie distincte |
| 3 | `--chart-3` `#16A34A` | troisième série / catégorie distincte |
| 4 | `--chart-4` `#F0A118` | quatrième série / catégorie distincte |
| 5 | `--chart-5` `#8B5CF6` | cinquième série / TVA ou catégorie distincte |
| 6 | `--chart-6` `#94A3B8` | sixième série / catégorie distincte |
| Positif | `--chart-positive` | tendance positive = vert succès |
| Négatif | `--chart-negative` | tendance négative = rouge danger |

`CATEGORY_COLORS` dans `src/lib/constants.ts` garde une couleur stable par
catégorie d’un écran à l’autre. Les revenus n’emploient pas le rouge de marque :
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
- **Focus** : `--ring` est le rouge de marque, visible avec un offset sur les
  cartes et le fond chaud.
- **Disabled** : opacity et curseur désactivé sont appliqués par les primitives
  UI ; aucun nouvel état coloré ambigu n’est créé.
- **Contraste** : les badges utilisent un texte sémantique soutenu sur une teinte
  claire, les CTA emploient un premier plan blanc, et les métadonnées restent
  sur `--muted-foreground`.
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
