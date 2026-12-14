<!-- coderabbit-ai-generated:v1 -->

# À vérifier — données des infractions

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8408b1017eba1f9c2253d0724c32b63eb6cfdb3272db1104c26568501343e894 -->

- `prisma/schema.prisma`, modèle `Infraction` (`type`, `amount`, `amountPaid`, `description`, `notes`) : les montants sont saisis par dossier ; le modèle ne comporte pas de champs structurés pour la classe, les points, les sanctions complémentaires ou l’article de loi. Les champs libres et les données de production n’ont pas été vérifiés.

<!-- /coderabbit-ai-generated:v1 -->
- `src/lib/infractions.ts`, `INFRACTION_TYPES` et `INFRACTION_TYPE_LABELS` : les sept types servent au classement des dossiers ; aucune classe de gravité juridique n’est définie. Ne pas déduire une classe à partir du type ou du statut.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a3834eac7c0ac4fc165a193a008e658d134d95582ecf5a663698efac963b3615 -->

- `src/lib/format.ts`, fonction `urgencyLabel` : les délais supérieurs à 30 jours y sont arrondis en mois. Dans la section Infractions, l’affichage utilise désormais des jours exacts ; les autres écrans n’ont pas été modifiés.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f3f50b8d0e6c2ab2582da733a4e40f94a5bfce625e725f2b64398776965ce5b2 -->

- `prisma/schema.prisma`, `Infraction.amount` et `src/app/api/infractions/route.ts`, création (`amount`) : le montant saisi ne porte pas de lien structuré vers un article ou une version juridique. Impossible de déterminer si un montant donné dépend du décret n° 2.24.655 ; aucune modification des montants n’a été faite.
- `src/lib/arabic-rental-pdf.ts` et `src/app/api/reservations/[id]/contract/route.ts` : ces documents mentionnent la loi 52-05 sans préciser la version ou les modifications applicables. La correspondance avec la version de référence demandée (loi 52-05 modifiée par la loi 116-14) reste à vérifier, sans présumer de l’application ou de l’entrée en vigueur d’une réforme ou du décret n° 2.24.655.
- Sources officielles : les pages d’accueil Adala et SGG sont accessibles, mais les textes de référence précis n’ont pas été obtenus lors de cette vérification ; les deux sites NARSA sollicités ont expiré. Les classes, points, sanctions, articles et montants n’ont donc pas pu être comparés aux sources officielles.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b373f3506881e5d582c784ef0039e85eeed365e267f29a6085f7e652a224c4b6 -->

- « Tasrih Tariq » : le demandeur précise que cette section concerne les déclarations préalables sur Tasrih Saeq. Dans le code, `TasrihPreDeclaration` suit la réservation et `TasrihDeclaration` suit séparément une infraction.
- `src/lib/tasrih/documents.ts`, `REQUIRED_PRE_DECLARATION_KINDS` et `TASRIH_PRE_DECLARATION_DOC_NOTICE` : la liste de contrôle utilise un justificatif d’affectation ; le type exact de justificatif pour une déclaration préalable est indiqué comme restant à vérifier avec NARSA. Ne pas présenter les documents facultatifs du PDF comme des obligations confirmées.
- `src/components/views/tasrih-pre-declaration-panel.tsx`, `fields` : la copie met les noms en majuscules sans accents, normalise le téléphone et modifie la présentation du numéro de pièce. Cet usage existant est à concilier avec la nouvelle demande de copie identique aux données en base ; la nécessité de ces transformations sur le portail n’a pas été vérifiée.
- `src/app/api/tasrih/pre-declarations/route.ts`, `upcoming` et `needsAttention` : la sélection est limitée à 100 réservations avant filtrage des déclarations actives. Elle ne suffit pas à garantir la visibilité de toutes les réservations à déclarer ; la fenêtre de rappel est configurable. La liste paginée retourne des déclarations existantes, pas toutes les réservations.
- `prisma/schema.prisma`, `TasrihPreDeclaration` et `TasrihStatusHistory.createdAt` : la date mémorisée est celle du changement de statut local ; aucune date de déclaration saisie séparément n’a été identifiée. Les statuts sont manuels et non synchronisés avec le portail.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dbdffeb5b39ca71a396991e6585edbba9b177e8a25f1626c06ce2c85a59f7871 -->

- Portail Tasrih Saeq : l’accès de consultation n’a pas abouti lors de l’audit ; fonctionnement et existence d’une API officielle non vérifiés.
- `src/components/views/tasrih-reservation-queue.tsx`, `TasrihReservationQueue` : pour les rôles autorisés à voir les réservations, la file croise les réservations avec les pages des déclarations existantes. Les rôles en lecture Tasrih seule conservent le périmètre du rappel existant. La complétude locale est connue lors de l’ouverture du dossier ; aucune acceptation par le portail n’en est déduite.
- `src/components/views/tasrih-pre-declaration-panel.tsx`, `visibleFields` : la copie formatée existante est conservée. Le mode « valeurs source » permet de copier les champs préremplis sans les transformations de copie ; la nature de la pièce d’identité est dérivée, pas saisie séparément dans ces données.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->


---

## À vérifier — Refonte du « Centre de pilotage » (présentation)

> Section ajoutée par la refonte. Les constats ci-dessus concernent les **infractions / Tasrih** et
> restent valables. Rien n'a été corrigé silencieusement ; l'onglet actif est signalé.

### Constats RETIRÉS après vérification (faux positifs — ne pas les rouvrir)

- **« Fuite de données » sur `/cockpit` public — RETIRÉ.** Une note antérieure affirmait que la page
  exposait des noms de clients et des montants sans authentification. **Non fondée** : la page
  publique rend des **fixtures** (`buildDemoSnapshot`) et l'endpoint live
  `GET /api/dashboard/cockpit` renvoie **401** sans session (vérifié directement).
  Aucune donnée client réelle n'est exposée.
- **« 8 actions » vs 9 jetons de filtre — RETIRÉ.** Les jetons des *Actions prioritaires* sont des
  comptages **par catégorie** ; une même action peut relever de deux catégories à la fois
  (ex. *Critiques* et *Départs et retours*). Une somme supérieure au total est **attendue**.
- **Écart « CA +72 % » vs graphique — NON PROUVÉ, consigné comme tel.** Le KPI calcule son delta via
  `comparableDelta(value, comparison._sum.totalTTC)` (`src/app/api/dashboard/cockpit/route.ts:209`),
  soit la même fenêtre *à date* du mois précédent (`src/lib/cockpit/dashboard-cockpit.ts:115-118`).
  Un écart apparent avec la légende du graphique n'a **pas** pu être tranché sans les fixtures.
  **Ne pas consigner comme bug avant preuve.**

### Constats CONFIRMÉS et non modifiés (hors périmètre)

- **Famille de widgets en doublon.** `src/components/cockpit/pilot/pilot-finance.tsx` n'a
  **aucun importeur** (0 mesuré) ; l'arbre réellement monté passe par `CockpitDashboard`
  (`cockpit-app.tsx:37`). La démo (`cockpit-demo-view.tsx`) et le dashboard authentifié
  (`cockpit-live.tsx`) montent **le même** `CockpitApp` et ne diffèrent que par la prop `snapshot`.
  Duplication documentée, **non supprimée** (changement de périmètre).
- **Dette de système mesurée** dans le CSS : 5 295 `px` codés en dur, 2 464 littéraux `#hex`,
  192 `!important` ; **16 points de rupture** distincts dont trois quasi-doublons
  (`639`/`640`, `767`/`767.98`, `1023`/`1023.98`/`1024`). Chiffres et détails dans `DESIGN.md`.
  Ce sont des indicateurs, pas des verdicts.

- **Libellés de rôle divergents, dont un qui ne correspond à aucun rôle.** Quatre sources nomment
  les rôles différemment : `src/lib/permissions.ts:15,25,35` → « Administrateur » / « Agent
  d'agence » / « Comptable » ; `src/lib/profile.ts:157-166` → identique, avec `Utilisateur` par
  défaut ; `src/components/views/settings-view.tsx:33-35` → « Administrateur » / **« Agent »** /
  « Comptable » ; `src/lib/cockpit/dashboard-demo.ts:493` → **« Gérant » / « المسيّر »**.
  Or `export type Role = "admin" | "agent" | "comptable"` (`permissions.ts:2`) : **« Gérant » n'est
  pas un rôle du système**. Vérifié : cette chaîne n'apparaît **qu'une seule fois dans tout `src/`**,
  dans la fixture de démonstration ; le chemin live affiche `roleLabel(...)`.
  *Portée : présentation seule* — le garde `403` de `route.ts:49` reste correct.
  *Conséquence pratique :* toute capture du `/cockpit` public affiche « Gérant », qui est un
  **artefact de fixture**, à ne pas confondre avec le libellé réel.
  *Non corrigé* : retirer « Gérant » modifierait une donnée de fixture, et harmoniser les libellés
  est une décision produit.

- **`--ds-warning` est le seul ton de statut sans rampe primitive propre.** `--ds-danger`,
  `--ds-success`, `--ds-info` et `--ds-amber` déclarent chacune **11 crans** (`50` → `950`) dans la
  portée primitive ; `--ds-warning` n'en déclare **aucun** et n'est qu'un **alias** de la famille
  `--ds-amber-*` : `--ds-warning: var(--ds-amber-700)`, `--ds-warning-line: var(--ds-amber-200)`,
  `--ds-warning-soft: var(--ds-amber-50)`, `--ds-warning-solid: var(--ds-amber-500)`. En thème
  sombre, ces quatre jetons deviennent des littéraux `#hex` et non des alias.
  *Non corrigé* : asymétrie de nommage sans effet visuel constaté — à trancher comme décision de
  système, pas comme correctif.

- **Contrastes — deux constats conditionnels seulement.** `--ds-line` à **1,20:1** (sombre) /
  **1,21:1** (clair) : jeton de trait, risque WCAG 1.4.11 **uniquement** là où il est la seule
  frontière d'un contrôle interactif. `--ds-brand` à **3,46:1** sur `--ds-canvas` sombre : échoue AA
  en **petit texte**, passe en grand texte / interface (≥ 3:1) et en fond de bouton (blanc dessus,
  **5,58:1**). *Non corrigés* : un correctif global écraserait un parti pris esthétique sur la foi
  d'un chiffre, et toucher une teinte est une modification de marque soumise à proposition
  avant/après. Mesures complètes et méthode dans `AUDIT.md`.
