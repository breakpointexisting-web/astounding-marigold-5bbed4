# AHMED RED CARS — Système de couleurs du dashboard

> Une couleur possède un rôle fonctionnel constant. La hiérarchie de lecture est
> d’abord portée par la typographie, l’espacement et le poids ; la couleur vient
> uniquement compléter le sens d’une information, d’un statut ou d’une action.

La source de vérité est `src/app/globals.css` : les tokens de `:root` (clair)
et `.dark` (sombre) sont exposés à Tailwind via `@theme inline`. Aucune page du
dashboard ne définit sa propre palette.

---

## 1. Surfaces et texte

| Rôle | Token | Valeur claire | Usage |
|---|---|---:|---|
| Background général | `--background` / `--paper` | `#F5F4F2` | fond de toutes les pages, y compris mobile |
| Carte principale | `--card` / `--paper-raised` | `#FFFFFF` | cartes, modales, popovers, en-tête |
| Surface secondaire | `--surface-secondary` / `--paper-deep` | `#F8F8F7` | champs, pistes, hover doux, surfaces de support |
| Bordure | `--border` | `#E5E3E0` | cartes, séparateurs, contrôles |
| Texte principal | `--foreground` / `--ink` | `#171717` | titres, données clés, montants |
| Texte secondaire | `--muted-foreground` | `#6B6B6B` | libellés, descriptions, métadonnées, axes |

La profondeur provient de la juxtaposition du fond chaud et des cartes blanches,
pas d’ombres lourdes. Les ombres, focus, états hover et surfaces de saisie sont
aussi définis par tokens dans `globals.css`.

---

## 2. Rouge de marque

| Token | Valeur claire | Rôle autorisé |
|---|---:|---|
| `--brand` / `--primary` | `#B5122B` | CTA principal, action active, navigation active, logo et identité |
| `--brand-hover` | `#9C0F24` | hover/pression du CTA |
| `--brand-soft` | mélange du rouge et de la carte | état actif de navigation, jamais statut métier |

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

| Rôle | Token texte (clair) | Aplat vif (clair) | Signification stable |
|---|---:|---:|---|
| Succès / vert | `--success` `#0A7D4E` | `--success-strong` `#12A05C` | disponible, confirmé, terminé, actif positif, paiement réussi, contrat signé |
| Attention / ambre | `--warning` `#B45309` | `--warning-strong` `#D17D00` | urgent, échéance proche, en attente, action bientôt requise |
| Danger / rouge | `--destructive` `#D42A1E` | `--destructive-strong` `#EF4444` | erreur, retard, impayé, indisponibilité, blacklist, action destructive |
| Information / bleu | `--info` `#2563EB` | `--info-strong` `#3B82F6` | réservation, nouvelle information, location en cours, planification |
| Neutre / gris | `--neutral-status` `#656B76` | `--neutral-strong` `#848C9A` | annulé, archivé, secondaire, sans priorité |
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
