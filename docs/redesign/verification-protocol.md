# Corrections de Phase 0 et protocole de vérification navigateur

Ce document corrige et complète `plan.md`, `baseline.md` et `skills-register.md`.
Il a été rédigé sans navigateur ni exécution de code : tout ce qui est marqué
« À VÉRIFIER » n'a PAS été testé.

## 1. Corrections factuelles (vérifiées dans le code)

| Constat | Preuve | Conséquence |
| --- | --- | --- |
| Les thèmes réels sont `html.midnight`, `html.signature`, `html.vivid` | `providers.tsx` : `ThemeProvider attribute="class" themes={["midnight","signature","vivid"]}` | Le bloc `.dark { ... }` de `rebirth-dashboard.css` n'est jamais activé (code mort). `plan.md` annonce à tort deux thèmes distincts. |
| « Midnight Showroom » est un thème CLAIR | `midnight-showroom.css` : `html.midnight { color-scheme: light; }`, « Argent nacé · Citron vert » dans les réglages | Décision du propriétaire : le garder clair. Le brief « Midnight = sombre » ne s'applique pas. |
| Un 3e thème existe (« Vivid premium ») | `settings-view.tsx` | À inclure dans toute vérification visuelle. |
| `before/` est vide, `after/` n'existe pas | listing du dépôt | Aucune comparaison avant/après n'existe. |
| Baseline sans navigateur | `baseline.md` | Aucun contrôle mesurable (scroll, contraste réel, tactile) n'a été exécuté. |
| Deux familles d'icônes dans `cockpit-dashboard.tsx` | imports `lucide-react` + `@phosphor-icons/react` | À unifier (voir § 4). |
| `<meta>` viewport `colorScheme: "dark"` et `themeColor #0A0C0F` dans `layout.tsx` alors que le thème par défaut est clair | `layout.tsx` | Hors périmètre dashboard, non modifié. À arbitrer. |

## 2. Ce que contient cette branche

`src/app/rebirth-v2.css` (importé dans `layout.tsx`, tout scopé sous `.rb-dashboard`) :

- neutres froids pour `html.midnight` (contrastes calculés, pas mesurés dans le navigateur) ;
- KPI différenciés par `data-metric` (alerte, jauge segmentée, cadence) ;
- panneaux command / registre / analytique, journal en registre plat ;
- le carmin de marque n'est plus utilisé pour les retours à l'heure (ils passent en encre neutre) afin de ne pas ressembler au danger ;
- cibles de 44 px sous 1024 px et sur écrans tactiles ;
- `letter-spacing` et majuscules désactivés en arabe ;
- anneau de focus de secours et mouvement réduit.

Non fait : réécriture TSX (KPI financiers, icônes, heures en `fr-FR` même en arabe), suppression du CSS mort (`.dark`, `dispatch.css`, etc.).

## 3. Protocole de vérification (à exécuter avec un vrai navigateur)

Pour chaque thème (`midnight`, `signature`, `vivid`) × langue (`fr`, `ar`) :

1. Captures du tableau de bord aux largeurs 320, 390, 768, 1024, 1366, 1440, 1920 dans `docs/redesign/after/`. Prendre aussi les captures « avant » depuis `main` dans `docs/redesign/before/`.
2. Scroll horizontal : `document.documentElement.scrollWidth <= window.innerWidth` à chaque largeur.
3. Premier écran à 1440×900 : le hero, les 4 KPI et le début de « Actions à traiter » sont visibles sans scroll.
4. Contrastes : mesurer avec l'outil du navigateur sur le texte et les pastilles de statut (seuil 4,5:1 texte, 3:1 composants). Les bordures de cartes (≈ 1,3:1) sont décoratives ; vérifier que les contrôles restent identifiables sans elles.
5. Cibles tactiles : à 390 px, chaque contrôle interactif mesure au moins 44×44 px.
6. Clavier : parcourir toute la page avec Tab / Maj+Tab, vérifier l'anneau de focus (y compris sur le hero sombre) et les flèches dans les onglets de mouvements.
7. RTL : `dir="rtl"` effectif sur le dashboard, mise en miroir correcte, police arabe chargée, aucune lettre arabe espacée, chiffres cohérents (heures actuellement en `fr-FR`).
8. États : chargement, vide et erreur de chaque bloc, via interception de requêtes ou mocks de test uniquement.
9. Mouvement réduit : `prefers-reduced-motion: reduce` supprime les soulèvements au survol.
10. `npm run build`, `npm run lint`, `npx tsc --noEmit`, `npm test` : comparer aux baselines (11 tests en échec, 1 erreur de lint, erreurs Prisma).

## 4. Suites recommandées (non faites ici)

- Unifier les icônes sur `lucide-react` (remplacer `CaretRight` de Phosphor).
- Vue financière : séparer visuellement réservé / encaissé / solde dû / impayés (vérifier d'abord `KpiBand`).
- Supprimer le bloc `.dark` mort et les couches CSS obsolètes une fois les captures validées.
