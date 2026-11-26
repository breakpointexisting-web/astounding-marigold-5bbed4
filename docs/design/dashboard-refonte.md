> **⚠️ Document historique — ne décrit plus l'état du code.**
>
> La direction visuelle en vigueur est **« Premium Clarity »** : voir `DESIGN-SYSTEM.md`, `docs/refonte/01…05*.md` et `src/app/tokens.css`.
> Ce qui suit (style verre, flou, bleu `#2563EB`) a été **remplacé** :
>
> - Le tableau de bord utilise des **surfaces solides** : aucun verre, aucun `backdrop-filter` (voir le commentaire « Tableau de bord — surfaces SOLIDES » dans `src/app/globals.css`).
> - La couleur de marque est le grenat `#8E1B2B` (danger : `#B42318`, information : `#175CD3`), et non plus le bleu `#2563EB`.
> - Les compteurs de tests ci-dessous datent de l'époque de la refonte « verre » et ne sont plus à jour.
>
> Le texte d'origine est conservé tel quel pour mémoire.

---

# Refonte du tableau de bord — « verre » (opérationnel d'abord)

## Source et décisions

- Méthode : [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) (`--design-system` et domaines `style` / `ux`) appliqué au tableau de bord de location.
- Choix validés par le propriétaire : refonte complète, style **verre**, priorité **opérationnelle** (retours, retards, réservations à confirmer).
- **Dérogation assumée** : le style verre (cartes translucides et flou) n'est pas dans `DESIGN-SYSTEM.md`. Elle ne concerne que le module tableau de bord (`.dashboard-view`). Les autres modules et les tokens de marque restent inchangés (bleu `#2563EB`, statuts `tone-*`).
- Non retenu de la recommandation de l'outil : l'accent vert `#22C55E` et la palette sombre slate, qui entreraient en conflit avec les tokens de statut et la marque du repo.

## Composition (desktop, ≥ lg)

1. Bandeau d'accueil (inchangé).
2. **Bento opérationnel** : « Nécessite votre attention » (4 colonnes) + « Retours prévus » (8 colonnes).
3. Indicateurs financiers (4 cartes, inchangées).
4. **Statuts + dernières réservations** : 5 + 7 colonnes.
5. Flotte et maintenance, revenus, finance (inchangés).

Sur mobile, l'ordre et les gabarits restent ceux de la version précédente : les blocs s'empilent.

## Implémentation

- `src/app/globals.css` : règle `.dashboard-view [data-slot="card"]` (fond translucide 78 % clair / 72 % sombre, flou 14 px, filet blanc, ombre bleutée légère). Repli opaque si `prefers-reduced-transparency`.
- `src/components/views/dashboard-view.tsx` : enveloppes de grille uniquement ; données, API et sous-composants inchangés.

## Vérification

- `vitest` : 398/399 tests passent. Le test `tests/tasrih.test.ts` échoue déjà sur `main` (sans lien avec ce changement).
- `eslint` sur `dashboard-view.tsx` : aucune erreur. `tsc` : aucune erreur dans le tableau de bord (les erreurs existantes concernent d'autres fichiers).
- Rendu visuel : non vérifié en navigateur (génération Prisma impossible hors ligne dans le bac à sable).
