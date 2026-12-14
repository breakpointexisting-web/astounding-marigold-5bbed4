# REDESIGN_LOGIC_MAP.md

**Objet.** Cartographier, widget par widget, la logique du « Centre de pilotage » **avant** toute
modification visuelle, afin que la refonte reste strictement présentationnelle.

> **LOGIQUE GELÉE.** Aucun changement de : accès aux données, routes API, schéma Prisma, SQL,
> calculs, formules, seuils, permissions ou règles métier. Couche présentation uniquement
> (composants, mise en page, style, jetons, structure de copie, états).

Ce document est **descriptif**. Il ne propose aucun changement. Toute divergence ou tout soupçon de
bug est consigné dans `A_VERIFIER.md`, jamais corrigé ici.

- **Base mesurée :** `main` @ `501d97dcaed3c3cdc89e143fc629904c4df4e70c` (déploiement confirmé sain).
- **Méthode :** lecture du code source réel + rendu DOM réel (Chrome headless) + réponse réelle de l'API.
- **Portée :** 3 fichiers de logique gelée + 1 contrat de types + l'inventaire des composants.

---

## 1. Le fait structurant : démo et interface réelle partagent le même arbre

| Chemin | Composant | Rôle |
|---|---|---|
| `src/components/cockpit/cockpit-demo-view.tsx` | `CockpitDemoView` | Route **publique** `/cockpit` → `buildDemoSnapshot` (fixtures) |
| `src/components/cockpit/cockpit-live.tsx` | `CockpitLive` | Dashboard **authentifié** → `GET /api/dashboard/cockpit` |
| `src/components/cockpit/cockpit-app.tsx` | `CockpitApp` | **Arbre partagé** — importe `CockpitDashboard` |

`CockpitDemoView` rend `<CockpitApp snapshot={demoSnapshot} …/>` ; `CockpitLive` rend
`<CockpitApp snapshot={liveSnapshot} …/>` (cockpit-live.tsx:4, :69, :111).

**Conséquence vérifiée :** la couche de présentation est **identique** entre la démo et le
dashboard réel ; seules les valeurs du `snapshot` diffèrent. Donc :

1. le rendu public de `/cockpit` est un **rendu fidèle** de la présentation réelle (utile pour la revue) ;
2. les captures **avant/après** peuvent être prises sur les fixtures — ce que le brief autorise
   explicitement (« utiliser les fixtures uniquement pour les captures et les tests ») ;
3. **aucune donnée client réelle n'est exposée publiquement** : l'API live renvoie `401` sans session
   (vérifié), et la page publique ne sert que des fixtures.

> **Correction honnête.** Une note antérieure suggérait une « fuite de données » sur `/cockpit` public.
> **Non fondée** : la page publique rend des fixtures et l'API live exige une session. Retirée.

---

## 2. Inventaire de présentation (composants réels)

Présence = nombre de fichiers du `src` qui importent le module (mesuré par `grep`).

| Module | Exporte | Rôle à l'écran | Importé par |
|---|---|---|---|
| `cockpit-app.tsx` | `CockpitApp`, `isCockpitTab` | Coquille + onglets + palette | entrée |
| `cockpit-dashboard.tsx` | `CockpitDashboard` | **Vue principale** du centre de pilotage | 1 |
| `dashboard-components.tsx` | `KpiCard`, `KpiBand`, `formatMovementAge`, `invoiceDueTone`, `invoiceDueLabel`, `actionTiming` | Bandeau KPI + libellés d'action | 3 |
| `operations-instruments.tsx` | `MovementScale`, `CockpitSignature`, `CollectionStatement` | Instruments opérationnels + relevé d'encaissement | 4 |
| `reading-charts.tsx` | `PeriodComparison`, `CountHistory`, `scaleCeiling`, `axisMAD` | Graphiques comparatifs | 3 |
| `finance-summary.tsx` | `FinanceSummary` | « Réservations TTC cumulées » (comparaison de périodes) | 1 |
| `daily-revenue.tsx` | `DailyRevenue` | Montant TTC par jour | 1 |
| `fleet-planning.tsx` | `FleetPlanning` | Planning de flotte 7 jours | 1 |
| `fleet-map.tsx` | `FleetMap` | État du parc | 1 |
| `billing-queue.tsx` | `BillingQueue` | Dossiers à facturer | 1 |
| `attention-brief.tsx` | `AttentionBrief` | Prochain départ / à surveiller | 1 |
| `date-availability.tsx` | `DateAvailability` | Disponibilité par date | 1 |
| `dashboard-reservation-planning.tsx` | `DashboardReservationPlanning` | Planning réservations | 1 |
| `workspace-index.tsx` | `WorkspaceIndex` | Index d'espace de travail | 1 |
| `dispatch-hero.tsx` | `DispatchHero` | Bandeau héro (action du jour) | 1 |
| `dispatch-navigation.tsx` | `DispatchHeader`, `DispatchRail` | En-tête + rail de navigation | 1 |
| `ck-shell.tsx` | `BrandLock`, `Sidebar`, `SidebarItem`, `Topbar`, `TopbarIconButton` | Chrome applicatif | 1 |
| `ck-command.tsx` | `CommandPalette` | Recherche ⌘K | 1 |
| `ck-primitives.tsx` | `PlateBadge`, `Initials`, `Sparkline`, `agingTier`, `Delta`, `ErrorState` | Primitives | 3 |
| `count-up.tsx` | `CountUp` | Animation de compteur | 1 |
| `pilot/pilot-top.tsx` | `PilotHero`, `PilotKpis`, `PilotActions`, `PilotMovements`, `freeOnDay` | **Famille historique** | 1 |
| `pilot/pilot-finance.tsx` | `PilotFinance`, `cumulative`, `axisCompact` | **Famille historique — 0 importeur** | **0** |
| `pilot/moroccan-plate.tsx` | `MoroccanPlate`, `isolatePlates` | Plaque MA (RTL-safe) | — |

> **À VÉRIFIER (non tranché, non modifié).** Il existe **deux familles de widgets** :
> `dashboard-*`/`cockpit-dashboard` (active : `CockpitApp` importe `CockpitDashboard`) et
> `pilot/*` (manifestement historique ; `pilot-finance.tsx` n'a **aucun importeur**). Voir
> `REDESIGN_IDEAS.md`. Toute suppression relèverait d'un changement de périmètre et sort du brief.

---

## 3. Le contrat de données (`DashboardSnapshot`)

`src/lib/cockpit/dashboard-types.ts` — type **bilingue** `Localized = string | Record<"fr"|"ar", string>`
→ l'arabe et le RTL sont réels, pas décoratifs.

| Champ (`dashboard-types.ts:181-204`) | Contenu | Note de logique |
|---|---|---|
| `source` | `"demo" \| "live"` | « Ne jamais substituer le jeu de démonstration à une section live en échec. » (:182) |
| `warnings` | clés publiques | **Jamais** de message d'exception (:174-179, :184) |
| `user` | `firstName, fullName, role{fr,ar}, agency` | (:186) |
| `now` | ISO | Pilote salutation, date, fenêtres (:187) |
| `kpis` | `KpiData[]` | 5 KPI, ordre ci-dessous |
| `actions` | `ActionItemData[]` | 7 `ActionKind`, 3 `Severity` |
| `fleet` | `FleetSlice[]` | 5 tranches (:191-228 route) |
| `planning` | `{days, rows}` | fenêtre 7 jours |
| `movements` | `{departures, returns}` | listes plafonnées |
| `notices` | `{id, tone, message}` | **toujours ≤ 2** (:194) |
| `searchIndex` | `SearchIndexEntry[]` | index léger (:161-170) |
| `todayCounts` | `{departures, returns}` \| null | **non plafonnés**, jour civil Casablanca (:197) |
| `overdueInvoices` | `{amount, count}` | factures **échues** (:200) |
| `unbilledReservations` | `{amount, count}` | **séparé** des impayées — jamais fusionné (:199, :201) |
| `period` | `{key, from, to, label{fr,ar}}` | fenêtre **par date de départ**, montant TTC seulement (:202) |

`DemoFlags` (:206-217) : `loading`, `error`, `empty`, `partial`, `extreme` — **les états sont des
données**, pas des branches cachées dans le JSX (cf. `dashboard-cockpit.ts:274-277`).

---

## 4. Barrières de permission (`route.ts`)

Garde d'entrée — `requireUser(req)` puis double contrôle (`route.ts:45-51`) :

- `route.ts:46` — pas de session → réponse du garde ;
- `route.ts:49` — rôle absent de `PERMISSIONS` **ou** pas `can("dashboard")` → `403`
  `« Accès au tableau de bord non autorisé. »` ;
- `route.ts:43-44` — commentaire explicite : montants, impayés et coordonnées clients, **jamais en public**.

Modules et combinaisons (`route.ts:52-55`) :

| Drapeau | Composition | Gate ce qui suit |
|---|---|---|
| `canVehicles` | `can("vehicles")` | flotte, occupation, disponibilité, échéances documents |
| `canReservations` | `can("reservations")` | revenus, mouvements, compteurs du jour |
| `canClients` | `can("clients")` | noms clients, listes noires |
| `canInvoices` | `can("invoices")` | impayées, échues, non facturées |
| `canMovements` | `reservations && vehicles && clients` | listes de mouvements, KPI `active` |
| `canPlanning` | `calendar && canMovements` | planning 7 jours |
| `canBlacklist` | `can("blacklist")` | `flagged` sur les lignes (select conditionnel :59) |

**Lecture isolée** — `read(allowed, keys, query)` (`route.ts:88-96`) : si `!allowed`, la source n'est
**ni interrogée ni signalée** comme défaillante ; sinon une exception ajoute uniquement les clés
passées à `warnings` et renvoie `null`. Une source en échec ne casse que ses sections (:27-31).

Gates par requête : `maintenance` (:151), `infractions` (:156),
`sinistres && agency non vide` (:161).

---

## 5. Modèle de temps (gelé)

`dashboardPeriod(now, parseDashboardPeriod(?period))` → `{period, current, reference, compareLabel}`
(`route.ts:63`).

- **Le filtre `?period=` ne s'applique QU'AU montant TTC** — jamais au jour opérationnel (:19-22).
- Fuseau d'agence **Africa/Casablanca** fait foi : `todayWindow`, `jourCivilMaroc`, `instantEnMaroc`
  (`route.ts:64-67`).
- Bornes : planning `J+7` (:66) ; documents `J+31` — « jusqu'à J+30 inclus » (:67).
- Filtres figés : `departuresDue` = `confirmed|pending` + départ aujourd'hui (:68) ;
  `returnsDue` = `active` + retour aujourd'hui (:69) ; `overdueDue` = `active` + fin **< début de
  journée** — un retour prévu aujourd'hui n'est **pas** en retard (:70-73) ;
  `missedDepartures` = `confirmed`, `actualStartDate: null`, départ `< now` (:77-79).
- Vérité comptable unique : KPI et relevé partagent le **même** ensemble via `receivablesWhere`
  (`route.ts:74-76, :82`) ; les non facturées passent par `unbilledWhere` (:82).

---

## 6. Formules gelées (`dashboard-cockpit.ts` — fonctions pures, testées)

| Fonction | Ligne | Règle exacte |
|---|---|---|
| `formatMAD` | :26-31 | espace **insécable** comme séparateur de milliers, arrondi entier, **jamais de décimale**, `—` si null/non fini, signe `-` préfixé |
| `formatCount` | :33-36 | idem sans « MAD » |
| `plural` | :39-41 | `9 dossiers` ; jamais `1 dossier(s)` |
| `formatPct` | :43-46 | entier + ` %` insécable |
| `formatSigned` | :48-53 | signe `+`/`−`/`±`, unité `%` \| `pt` \| `j` |
| `parsePlate` | :78-97 | `34567-C-8` → `{number, letter, prefecture, spoken}` ; format ancien `WIAQI-12345` conservé tel quel |
| `monthToDateWindow` | :104-108 | mois + `dayOffset`, du 1er à **aujourd'hui** 23:59:59.999 |
| `comparableDelta` | :115-118 | `round((current − reference)/reference × 100)` ; **`null` si `reference ≤ 0`** — « pas de +100 % inventé » |
| `occupancyRate` | :121-131 | `rented / (total − maintenance − hors service)`, borné `0…100`, arrondi ; dénominateur ≤ 0 → `0` |
| `availabilityRate` | :134-137 | `available / total`, borné `0…100` |
| `SEVERITY_RANK` | :142-146 | `critical 0, high 1, medium 2` |
| `returnSeverity` | :152-156 | **≥ 7 j → critical**, ≥ 1 j → high, sinon medium (« au-delà de 7 jours ce n'est plus en retard, c'est un contentieux ») |
| `lateLabel` | :159-162 | `+23 j` ; `undefined` si ≤ 0 |
| `daysBetween` | :165-169 | jours pleins, `floor` |
| `sortActions` | :176-189 | gravité → **ancienneté décroissante** → montant décroissant → **index (tri stable)** : « l'écran ne saute pas » |
| `sortMovements` | :192-201 | `offsetDays` croissant → index (stable) |
| `statusLine` | :208-236 | **une** phrase, 2 faits max, **risque uniquement** ; le volume du jour vit dans les onglets ; le compte de retards n'est ajouté que s'il apporte un **nombre nouveau** (:228-232) |
| `localized` | :239-242 | repli sur `fr` |
| `greetingFirst` | :248-263 | `Bonjour` <12h, `Bon après-midi` <18h, `Bonsoir` sinon, **Africa/Casablanca** ; variante AR |
| `todayLabel` | :265-272 | `fr-MA` / `ar-MA`, timezone agence |
| `isAllClear` | :278-280 | `actions.length === 0` |
| `compactMAD` | :283-291 | ≥ 1 M → `1,2 M MAD` (virgule décimale) ; renvoie aussi `full` — **jamais de troncature de chiffre** |
| `NAME_CLAMP` / `splitClientName` | :294-305 | 34 caractères ; initiales = 2 premiers mots |
| `progressBetween` | :308-313 | position 0…100, `0` si fenêtre invalide |

---

## 7. Les 5 KPI — source, formule, format, ordre

Ordre d'émission dans `kpis[]` = ordre d'affichage (revenu → occupation → disponibles → impayées → en cours).

| # | `id` | Libellé FR | Source Prisma | Formule | Gate | Format | Réf. |
|---|---|---|---|---|---|---|---|
| 1 | `revenue` | Montant des réservations TTC | `reservation.aggregate` sur `status ∈ {completed, active, confirmed}` + `startDate ∈ current` | `_sum.totalTTC` ; `delta = comparableDelta(value, comparison._sum.totalTTC)` | `canReservations` | `mad` + `%` | route:97-99, :122, :197-215 |
| 2 | `occupancy` | Taux d'occupation | `vehicle.findMany` (statuts comptés) | `occupancyRate({rented, maintenance, total})` | `canVehicles` | `pct` | route:218-236 |
| 3 | `available` | Disponibles aujourd'hui | idem flotte | `count("available")` + `availabilityRate` | `canVehicles` | `count` | route:237-241 |
| 4 | `unpaid` | Factures à encaisser | `invoice.aggregate` sur `receivablesWhere(…, "outstanding")` | `max(0, _sum.totalTTC − _sum.paidAmount)` | `canInvoices` | `mad` | route:140-142, :277-293 |
| 5 | `active` | Locations en cours | `reservation.count({status: "active"})` | comptage direct, `overdueCount` en pied | `canReservations` | `count` | route:124, :294-303 |

**Séries `spark`** : uniquement pour `revenue` — un point par jour de la fenêtre, **zéros inclus**,
plafonné à 40 points, et la série **somme exactement au KPI affiché** (`route.ts:199-206`).

**Indicateurs séparés, jamais fusionnés** : `unbilledReservations` (sans facture) et
`overdueInvoices` (échues) — `route.ts:273-276`, :415-418.

---

## 8. Les 7 types d'action — seuils figés

Construits en `route.ts:326-402`, puis triés par `sortActions` (gravité → ancienneté → montant).

| `kind` | Seuil de gravité | Montant | Cible | Réf. |
|---|---|---|---|---|
| `unpaid` | `high` si échéance passée, sinon `medium` | solde `max(0, totalTTC − paidAmount)` | `invoices` | :328-340 |
| `maintenance` | **`critical` si ancienneté ≥ 7 j**, sinon `high` | — | `maintenance` | :341-349 |
| `infraction` | **`high` si solde ≥ 1 000**, sinon `medium` | `max(0, amount − amountPaid)` | `infractions` | :350-358 |
| `claim` | `medium` (constant) | `Number(montantEstime) \|\| 0` | `sinistres` | :359-367 |
| `document` | **`high` si échéance ≤ 7 j**, sinon `medium` | — | `vehicles` | :368-382 |
| `late_return` | `returnSeverity(âge)` → 7 j/1 j/medium | solde du dossier | `reservations` | :383-391 |
| `late_departure` | `high` (constant) | — | `reservations` | :393-402 |

Plafonds de lecture (`take`) — **inchangés** : départs 10 (:130), retours 8 (:134), retards 8 (:138),
impayées 6 (:146), maintenance 4 (:154), infractions 4 (:159), sinistres 3 (:164),
documents 3 (:368), lignes de planning 8 (:258), recherche 40/40/20 (:166-168).

Pieds et libellés toujours bilingues via `FR_AR(fr, ar)` (`route.ts:34`).

---

## 9. Formats de sortie (à ne pas altérer)

- **Monnaie** : `94 500 MAD`, espace insécable, sans décimale ; ≥ 1 M → `1,2 M MAD` (virgule).
- **Pourcentages** : `23 %` ; deltas `+72 %`, unités `pt` / `j`.
- **Retards** : `+23 j` (jamais « il y a 23 jours » dans une colonne).
- **Pluriels** : `9 dossiers`, `1 dossier`, `2 retours` — jamais `(s)`.
- **Dates** : `fr-MA` et `ar-MA`, fuseau `Africa/Casablanca` ; salutation selon l'heure locale.
- **Plaques** : `34567-C-8` insécable et non inversée en RTL (`parsePlate`, `MoroccanPlate`).
- **Valeurs indisponibles** : `—` (jamais `0` ni `NaN`).

---

## 10. Invariants opposables à la refonte

1. La couche logique (`route.ts`, `dashboard-cockpit.ts`, `dashboard-period.ts`, `receivables.ts`,
   `permissions.ts`) **n'est pas modifiée** — pas même un commentaire fonctionnel.
2. **Aucun KPI, widget, onglet, action ou information n'est supprimé.** Réorganiser est permis.
3. Les 5 KPI, leurs libellés, leurs formats et leur ordre restent identiques.
4. Les libellés d'états vides/erreur/chargement/extrêmes restent atteignables
   (`loading`, `error`, `empty`, `partial`, `extreme`).
5. Le bilingue FR/AR et le RTL restent fonctionnels ; les thèmes clair et sombre restent de
   premier ordre.
6. Les nombres affichés pour un `snapshot` donné doivent être **bit à bit identiques** avant/après
   (mêmes fonctions de formatage, mêmes arrondis).

---

## 11. Points consignés dans `A_VERIFIER.md` (non corrigés)

1. **« +72 % » vs « +100 % »** — *hypothèse antérieure, non confirmée.* Le KPI utilise
   `comparableDelta(value, comparison._sum.totalTTC)` (:209), soit la **même fenêtre à date du mois
   précédent**. Un écart avec la légende du graphique ne peut être tranché **qu'avec les fixtures**
   (`dashboard-demo.ts`). **À vérifier — ne pas consigner comme bug avant preuve.**
2. **« 8 actions » vs 9 jetons de filtre** — les jetons sont des comptages **par catégorie** ; une
   même action peut relever de deux catégories (ex. *Critiques* et *Départs et retours*). Une somme
   supérieure au total est donc **attendue**. *Non fondé — retiré.*
3. **« Fuite de données » sur `/cockpit` public** — **non fondée** : la page publique rend des
   fixtures et l'API live renvoie `401`. *Retiré.*
4. **Famille `pilot/*` en doublon** — `pilot-finance.tsx` n'a **aucun importeur** ; l'arbre actif
   passe par `CockpitDashboard`. **Documenté, non modifié** (hors périmètre).

---

## 12. Ce que ce document n'est pas

- Ce n'est **pas** une proposition de design (voir `DESIGN.md`, `design-system/MASTER.md`).
- Ce n'est **pas** une liste d'améliorations (voir `REDESIGN_IDEAS.md`).
- Ce n'est **pas** un feu vert pour toucher à la logique : il existe pour **prouver** que la refonte
  ne l'a pas touchée.
