# Audit couleurs — avant migration vers les design tokens

Audit réalisé sur `src/**` (hors `src/app/api/**`, hors génération PDF/e-mail).
Commandes utilisées : recherche des `#rrggbb`, `rgb()/rgba()`, classes Tailwind
arbitraires `bg-[#...]` et classes de palette Tailwind (`text-red-500`, …).

## 1. État initial

Le projet disposait déjà d'une base de tokens dans `src/app/globals.css`
(`--brand`, `--success`, `--warning`, `--info`, `--destructive`, `--chart-*`…).
Les composants de vues étaient donc majoritairement propres. Les couleurs en dur
restantes se regroupaient ainsi :

### Marque (rouge signature) — À MIGRER
| Emplacement | Valeur | Fonction |
|---|---|---|
| `globals.css` `:root` | `#c8102e`, `#a90d26`, `#8e0b1e`, `#fdecea`, `#f2c4c9` | brand / hover / deep / soft / border |
| `globals.css` `.dark` | `#ef4051`, `#f45b68`, `#c8102e`, `#2a1116`, `#552028` | idem, thème sombre |
| `globals.css` `--chart-2` | `#c8102e` / `#f0525f` | série data « marque » |
| `globals.css` bloc login | `--login-red`, `--login-red-hover`, `--login-button*`, `--login-red-soft`, `--login-red-border` | duplication complète de la palette de marque |
| `globals.css` (halos login/hero/sidebar) | `rgba(200, 16, 30, …)` ×5 | `#c8102e` en rgba |
| `globals.css` (focus/erreur login) | `rgba(239, 64, 81, …)` ×3, `#ef3144`, `#e12235` | rouge de marque dupliqué |

### Succès / Warning / Danger / Info / Neutre — À MIGRER
| Emplacement | Valeur | Fonction |
|---|---|---|
| `globals.css` `.avatar-tint-0..5` | 12 hex clairs + 6 hex sombres | dupliquaient `--info/-success/-warning/-destructive/-teal/-violet` + leurs tints |
| `globals.css` `.status-dot--ok` | `#169b62` + `rgba(22,155,98,.11)` | succès |
| `components/ui/toast.tsx` | `text-red-300/50`, `ring-red-400`, `ring-offset-red-600` | danger |

### Ombres / bordures / surfaces — À MIGRER
| Emplacement | Valeur |
|---|---|
| `ui/dropdown-menu.tsx`, `ui/select.tsx` | `shadow-[…rgba(10,10,10,0.18)…]` (×2) |
| `ui/select.tsx` | `shadow-[0_1px_2px_rgba(15,23,42,0.03)]` |
| `ui/tabs.tsx` | `shadow-[0_1px_2px_rgba(15,23,42,0.06)]` |
| `views/clients-view.tsx` | `hover:shadow-[…rgba(10,10,10,0.16)]` |
| `globals.css` | `#ffffff` / `rgba(255,255,255,…)` sur surfaces sombres, `#090a0c` |

### Marque tierce — CENTRALISÉ (mais conservé tel quel visuellement)
| Emplacement | Valeur | Fonction |
|---|---|---|
| `views/whatsapp-signature-button.tsx` | `#25D366`, `#128C7E` | couleurs officielles WhatsApp |

## 2. Couleurs CONSERVÉES en dur (raison fonctionnelle) — non touchées

- `lib/email.ts` (23 hex) : HTML d'e-mail, les clients mail ne supportent pas
  les variables CSS ni `color-mix()`.
- `lib/vehicle-photo.ts`, `lib/avatar-photo.ts` (`#ffffff`) : fond de canvas
  pour l'encodage d'image.
- `components/shared/signature-pad.tsx` (`#1f2937`, `#ffffff`) : le pad doit
  rester blanc/encre foncée quel que soit le thème, car la signature est
  ensuite incrustée dans un PDF à fond blanc.
- `components/ui/chart.tsx` (`#ccc`, `#fff`) : ce ne sont pas des couleurs
  appliquées mais des **sélecteurs** ciblant les attributs par défaut de
  Recharts (`[stroke='#ccc']`).
- `app/demo/mock-data.ts` : données de démonstration (donnée dynamique).
- `lib/constants.ts` : déjà 100 % tokens (`tone-*`, `var(--chart-*)`) — les
  couleurs de catégories/statuts restent pilotées par la donnée.

## 3. Système de tokens cible

Défini une seule fois dans `src/app/globals.css` (`:root` + `.dark`), exposé à
Tailwind via `@theme inline` :

`primary`, `primary-hover`, `primary-soft`, `success`, `success-soft`,
`warning`, `warning-soft`, `danger`, `danger-soft`, `info`, `info-soft`,
`neutral`, `neutral-soft`, `background`, `surface`, `surface-raised`,
`border`, `text`, `text-secondary`, `text-muted`.

Les noms historiques (`--brand`, `--destructive`, `--*-tint`, `--ink*`,
`--paper*`) sont conservés comme **alias** des mêmes valeurs afin de ne casser
aucun composant existant : une seule source de vérité, deux vocabulaires.
