# 5 — IMPLÉMENTATION

## Arborescence livrée

```
src/app/
  cockpit.css                     feuille autonome : tokens, primitives, RTL
  cockpit/page.tsx                aperçu public + ?state=loading|empty|error|extreme
  api/dashboard/cockpit/route.ts  GET Prisma → DashboardSnapshot (gardé par session)
src/components/cockpit/
  ck-icon.tsx                     jeu d'icônes unique (trait 1,5 px)
  ck-primitives.tsx               Button, StatusBadge, PlateBadge, Delta, Sparkline, StackedBar,
                                  Skeleton, EmptyState, ErrorState, SectionHeader, LinkAction
  ck-shell.tsx                    barre latérale 5 groupes, repli, tiroir, pied de compte
  ck-command.tsx                  palette ⌘K (clavier, focus restitué)
  dashboard-components.tsx        KpiCard, ActionItem, DataRow, FleetSplit, PlanningGantt, ScreenHeader
  cockpit-dashboard.tsx           l'écran, dans l'ordre des trois questions
  cockpit-app.tsx                 coque : thème, langue, toasts, notifications
  cockpit-live.tsx                branchement réel (chargement / erreur / reprise)
src/lib/cockpit/
  dashboard-types.ts              contrat DashboardSnapshot (aucun calcul)
  dashboard-cockpit.ts            logique pure : tri, deltas, occupation, plaques, périodes
  dashboard-demo.ts               jeu de démo marocain (38 véhicules, 27 locations)
tests/cockpit-v2.test.ts          28 tests : contrastes, logique, RTL, discipline d'écran
```

## Composants réutilisables (contrats)

| Composant | Props essentielles | Garantie |
|---|---|---|
| `KpiCard` | `kpi`, `lang`, `loading` | libellé, valeur formatée selon `format`, delta + référence, contexte ; une carte = un chiffre |
| `StatusBadge` | `tone`, `label`, `dot` | **mapping unique** tonalité → couleur (6 tonalités), jamais un hexadécimal en dur |
| `PlateBadge` | `plate`, `compact` | trois cellules `numéro · lettre · préfecture`, `direction: ltr`, `unicode-bidi: isolate`, `aria-label` lu à voix haute |
| `ActionItem` | `item`, `lang`, `onAction`, `last` | filet de gravité, montant `dir="ltr"`, bouton toujours visible, action au clic et au clavier |
| `SidebarItem` | `item`, `active`, `collapsed` | actif sobre, badge unique, `aria-current="page"`, cible 44 px en mobile |
| `DataRow` | `row`, `lang`, `onAction`, `onCall` | heure + retard, plaque, client, téléphone cliquable, badge, solde |

Chaque composant accepte `lang: Locale` et lit ses textes via `localized()`. **Aucune chaîne française n'est écrite en dur dans le JSX d'une carte** : un texte d'action qui ne serait pas traduit est considéré comme un bug bloquant (c'est exactement la régression qui a été corrigée en cours de route).

## Données : contrat et branchement

`DashboardSnapshot` porte `user, now, kpis[≤5], actions, fleet, planning{days,rows}, movements{departures,returns}, notices[≤2], searchIndex, period, warnings`.

La route `GET /api/dashboard/cockpit` :

- exige une session (`requireUser`) — montants, impayés et téléphones clients ne sont pas publics ;
- dérive le prénom et le rôle **de la session**, pas d'une constante ;
- renvoie **toujours** la forme complète : chaque module est dans son propre `try/catch`, un échec partiel remplit `warnings` et laisse l'écran debout ;
- calcule côté serveur ce qui est décidable : occupation (loués + atelier / parc), delta comparable (fenêtre « à date » du mois précédent, `null` si la référence est vide), libellés de retard (`+23 j`), gravité ;
- répond `Cache-Control: no-store` : un tableau de bord ne se met pas en cache.

Aucune dépendance ajoutée au projet. `vite` a été ajouté en `devDependency` **uniquement** parce que `vitest@5` le déclare en pair et que `node_modules` est reconstruit à chaque session : sans lui, la suite de tests ne démarre pas. Aucune bibliothèque de graphiques, de dates ou d'icônes n'a été installée — le Gantt, les sparklines et les 24 glyphes sont écrits à la main.

## États obligatoires

| État | Rendu | Preuve |
|---|---|---|
| Chargement | 5 skeletons de KPI (mêmes hauteurs), 6 lignes d'action squelettées, frise fantôme | `?state=loading` |
| Vide | centre d'action : « Tout est traité », aucun onglet inventé, `Rien d'urgent. La journée est prête.` | `?state=empty` |
| Erreur | bloc de reprise « Le tableau de bord n'a pas pu se charger », bouton `Réessayer`, aucune saisie perdue | `?state=error` |
| Extrêmes | retard **60 j**, nom de **41 caractères** (`Abdellah Benjelloun El Idrissi El Ouazzani`), montant **1 248 600 MAD** | `?state=extreme` |

Les quatre états sont aussi couverts par des assertions dans `tests/cockpit-v2.test.ts` (présence des branches, valeurs extrêmes, absence de doublon dans la ligne de statut).

## Mode sombre

Même structure de jetons, valeurs recomposées : canevas `#06080B`, surface `#0E1117`, CTA `#A82438` (blanc à 7,06:1), sémantiques claires sur lavis très sombres. Les ombres sont réduites (une ombre portée sur fond noir devient un halo sale), les filets prennent le relais. Le contraste est vérifié paire par paire par le test (17 paires sombres). Bascule par bouton dans la barre supérieure, état persisté, `color-scheme` défini pour que les champs natifs suivent.

## FR + AR / RTL

- `dir` posé sur la coque, jamais sur un fragment isolé.
- **Propriétés logiques uniquement** : `ms/me`, `ps/pe`, `start/end`, `border-inline-*`, `inset-inline-*`. Le test échoue si un `left/right`, `ml/mr`, `pl/pr` réapparaît dans les composants.
- Trois exceptions assumées et documentées, parce que ce sont des objets physiques et non des éléments de mise en page : la **plaque** (`ltr`), la **frise du Gantt** (le temps va de gauche à droite dans les deux langues) et les **chiffres** (`dir="ltr"` + `.ck-num`).
- Typographie arabe : IBM Plex Sans Arabic, interlettrage remis à zéro, interlignage +8 %.
- Traduction réelle, pas de translittération : 80+ chaînes d'interface et 8 textes d'action bilingues ; les mois suivent l'usage marocain (`نونبر`, `كتوبر`).

## Accessibilité

- **Focus clavier visible** : `outline: 2px solid var(--ck-focus)` + halo de 4 px sur toute cible, y compris dans les zones sombres. Aucun `outline: none` sans remplacement.
- **Cibles tactiles ≥ 44 px** sur mobile (`.ck-tap`, `.ck-tap-icon`), et le plancher global du projet (48 px) reste actif.
- Sémantique : `role="tablist"/"tab"`, `aria-selected`, `aria-current="page"`, `aria-live="polite"` sur les toasts, `aria-label` explicite sur les boutons d'icône, plaque lue en clair (`34567, C, 8`).
- `prefers-reduced-motion` respecté ; aucun texte porteur d'information sous 12 px ; aucun statut signalé par la couleur seule (toujours icône ou libellé).

## Vérifications exécutées

```
npx tsc --noEmit          → 0 erreur sur src/app, src/components/cockpit, src/lib/cockpit
npx vitest run            → 19 fichiers / 500 tests verts (dont tests/cockpit-v2.test.ts : 28)
npx next dev              → /, /cockpit, /api/dashboard/cockpit compilent
```

Captures de recette (non versionnées, `captures/` est ignoré par git) : `cockpit-1440.png`, `cockpit-1440-bas.png`, `cockpit-1024.png`, `cockpit-390.png`, `cockpit-ar.png`, `cockpit-sombre.png`, `cockpit-sombre-ar.png`, `etat-vide.png`, `etat-erreur.png`, `etat-chargement.png`, `etat-extreme.png`.

## Hypothèses explicites (aucune question posée)

1. **Stack** : Next.js 15 / React 19 / Tailwind v4 déjà en place → refonte dans cette stack, aucune migration.
2. **Base** : PostgreSQL via Prisma, mais le client Prisma n'est pas générable dans cet environnement (téléchargement de binaires bloqué) → la route est écrite contre le schéma réel et l'écran est démontré sur un jeu de données figé, réaliste et marocain.
3. **Rôles** : la table `User` du schéma fournit `name`, `role`, `agency` → le prénom de la salutation vient de là ; en l'absence de prénom, le premier mot du nom complet est utilisé.
4. **TVA** : 20 %, affichée en mention TTC sur le KPI revenus et en « dont TVA collectée » sur le recouvrement — jamais additionnée deux fois.
5. **Période de comparaison** : « à date » (1er → jour courant du mois précédent), parce que comparer 23 jours à 31 gonfle artificiellement les deltas.
6. **Week-end** : vendredi–samedi, usage marocain, teinté dans le Gantt.
