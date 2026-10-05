# Référence visuelle — Sinistres

## Statut

**Sinistres est la source de vérité visuelle de l'application interne.** Les
modules métier peuvent conserver leur structure fonctionnelle propre, mais ne
doivent pas créer une seconde grammaire de surfaces, de contrôles ou de statuts.

Sources auditées :

- `src/components/views/sinistres-view.tsx`
- `src/components/views/sinistre-create-dialog.tsx`
- `src/components/views/sinistre-declaration-wizard.tsx`
- `src/components/views/sinistre-constat-dialog.tsx`
- `src/components/views/sinistre-documents-section.tsx`
- `src/components/views/sinistre-deadline.tsx`
- `src/components/views/sinistre-croquis.tsx`

## Règles extraites

### Hiérarchie

- Titre de page : `.h-title`
- Contexte de page : `.h-subtitle`
- Titre de section/label : `.h-eyebrow`, avec `.text-brand-text` uniquement
  lorsqu'il sert de repère structurel.
- Donnée primaire : `.h-data-1`; donnée secondaire : `.h-data-2`.
- Métadonnée : `.h-meta`; référence, plaque, date structurée : `.h-ref` ou
  `.plate-chip`.
- Montant : `.h-amount-*` avec chiffres tabulaires.

### Surfaces et espacement

- Canevas neutre, cartes blanches à bordure fine et ombre courte via `Card`.
- Pages opérationnelles : `space-y-6`.
- Cartes de filtres : `Card` + `p-4`.
- Listes : `space-y-3`; cartes cliquables : `hover:bg-surface-hover`.
- Sections de détail : `rounded-xl border border-border p-4`.

### Couleur

- `brand` (rouge) : CTA principal, navigation active, étape sélectionnée,
  repère de section ou icône pertinente. Il ne signifie jamais une erreur.
- Les états métier utilisent exclusivement `tone-success`, `tone-warning`,
  `tone-danger`, `tone-info` ou `tone-neutral` et contiennent texte + signe
  visuel.
- Éviter les aplats décoratifs, les gradients et les ombres lourdes.

### Contrôles et états

- CTA principal : bouton `brand`; actions voisines : `outline`; action
  irréversible : `destructive` ou `destructive-outline`.
- Champs : primitives `Input`, `Select`, `Textarea`, labels `.h-eyebrow`.
- Recherche : icône `AppIcon` neutre placée au début + `ps-9`.
- États vides : icône neutre, titre `.h-data-1`, explication `.h-meta`, CTA
  outline optionnel.
- Dialogues : largeur mobile `95–96vw`, hauteur bornée et défilement interne
  pour les formulaires longs.

### Responsive

- En-tête en colonne puis en ligne à partir de `sm`.
- CTA pleine largeur sur mobile, intrinsèque à partir de `sm`.
- Filtres d'abord en colonne; grilles plus denses à `md`/`xl` seulement.
- Sur petit écran, masquer les informations secondaires plutôt que réduire les
  tailles de lecture critiques.
- Employer les propriétés logiques Tailwind (`ps`, `pe`, `ms`, `me`, `start`,
  `end`) afin de préserver le rendu RTL.

## Primitives partagées

- `PageHeader` : géométrie d'en-tête de Sinistres.
- `FilterBar` : surface de filtres de Sinistres; son contenu reste propre au
  module.
- `EmptyState` : état vide de Sinistres.
- Primitives existantes conservées : `Card`, `Button`, `Input`, `Select`,
  `Dialog`, `Tabs`, `Table`, `StatusBadge`, `AppIcon`, `IconTile`.
