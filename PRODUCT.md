# PRODUCT.md — Contexte produit du « Centre de pilotage »

**Objet.** Décrire le produit, ses utilisateurs réels et ses contraintes, pour que la refonte
serve un usage et non une esthétique. Ce document est **descriptif** : il constate, il ne décide pas.

Toutes les affirmations sont ancrées `fichier:ligne`. Les **hypothèses** sont marquées comme telles.

---

## 1. Ce qu'est le produit

Une application interne de **gestion d'agence de location de véhicules**, exploitée par
**AHMED RED CARS** (agence de Casablanca, Maroc). Ce n'est **pas** un site client : c'est un
**back-office d'exploitation**. L'en-tête rendu le confirme : `AHMED RED CARS — Gestion d'agence`.

Le « Centre de pilotage » (`/cockpit`) en est l'écran d'accueil : ce qu'un responsable ouvre
le matin pour savoir **ce qui réclame une décision aujourd'hui**.

Navigations du produit (relevées sur le rendu réel) :
`PILOTAGE` → **Centre de pilotage** · `OPÉRATIONS` → Flotte, Réservations, Clients, Liste noire,
Finance, Factures, Maintenance · `RISQUES & CONFORMITÉ` → Sinistres, Infractions, Tasrih-Saeq ·
`ADMINISTRATION` → Paramètres, Audit.

## 2. Qui l'utilise — les rôles réels

Le type est explicite : `export type Role = "admin" | "agent" | "comptable";`
(`src/lib/permissions.ts:2`). **Trois rôles**, avec des droits réellement différents :

| Rôle | Libellé affiché | Peut voir | Peut modifier | Comptabilité | Liste noire |
|---|---|---|---|---|---|
| `admin` | **Administrateur** | dashboard, véhicules, réservations, calendrier, factures, maintenance, clients, liste noire, paramètres, audit, infractions, tasrih, sinistres | quasiment tout ; `canDelete: true` ; gère les utilisateurs | oui | oui |
| `agent` | **Agent d'agence** | dashboard, véhicules, réservations, maintenance, clients, liste noire, infractions, tasrih, sinistres | ces mêmes modules ; `canDelete: false` | **non** | oui |
| `comptable` | **Comptable** | dashboard, **factures**, clients, infractions, tasrih, sinistres | **factures uniquement** | oui | **non** |

*Source : `src/lib/permissions.ts:14-51`.*

**Conséquence pour le design — décisive.** Le cockpit est **filtré par rôle**. `route.ts` calcule
`canVehicles / canReservations / canClients / canInvoices`, puis
`canMovements = canReservations && canVehicles && canClients` et
`canPlanning = can("calendar") && canMovements` (`src/app/api/dashboard/cockpit/route.ts:52-53`).
Un `comptable` **n'a donc ni mouvements ni planning** : sa matinée tient surtout aux **factures et
aux impayés**.

> **Un écran vide de widgets est un état légitime, pas un bug.** Le redesign doit rendre cet état
> **intentionnel** (« rien à signaler ») et non pas cassé.

## 3. Le travail de l'écran — à quoi il sert

Le cockpit répond à une seule question : **que dois-je faire maintenant ?** Sa hiérarchie
d'information, telle qu'elle existe, est celle de la décision :

1. **Chiffres de tête** — 5 KPI, dans cet ordre figé : `revenue | occupancy | available | unpaid | active`.
2. **Actions prioritaires** — par nature : paiements, entretien, infractions, sinistres,
   documents, retards.
3. **Mouvements du jour** — départs et retours, avec le geste attendu
   (`À signer` / `À encaisser` / `Contrat signé`, `Retour attendu` / `En retard`).
4. **Contexte** — trésorerie, planning de flotte, indicateurs de performance.

Le vocabulaire métier est **spécifique et doit rester exact** : `TTC`, `MAD`, `Impayé`,
`Dossiers à facturer`, `Tasrih-Saeq`, `Sinistres`, `Infractions`, `Liste noire`.

## 4. Rythme et unités

- **Jour civil de Casablanca.** Les compteurs « aujourd'hui » portent sur la journée civile
  marocaine, pas sur 24 h glissantes — et la **période sélectionnée ne s'y applique jamais**
  (elle ne porte que sur le montant TTC). *`src/app/api/dashboard/cockpit/route.ts`, filtre de période.*
- **Trois périodes** : `month` (mois courant) · `previous` (mois précédent, référence de
  comparaison) · `week`.
- **Monnaie** : MAD, montants **TTC**, formatés avec espace insécable (`formatMAD`).
- **Locale** : français **et** arabe, avec arabe en **RTL** (`Localized = string | {fr, ar}`).
  L'arabe est un **vrai** support, pas un habillage.
- **Deux thèmes** : clair et sombre, tous deux de premier ordre (le contrôle « Thème » est dans la
  barre supérieure).

## 5. L'équilibre des priorités du design

Écarts qui comptent vraiment pour l'utilisateur, du plus au moins grave :
un **contrat non signé** ou un **retour en retard** immobilise un véhicule ; un **impayé** coûte
de la trésorerie ; **une maintenance planifiée dépassée** immobilise aussi ; une **infraction** ou
un **sinistre** est une échéance administrative. Le design doit refléter **cet** ordre — pas un ordre
purement alphabétique ou de mise en page.

## 6. Ce que « premium » veut dire ici

Pas du luxe décoratif : de la **confiance**. Concrètement, et c'est ce que la refonte doit produire :

- **Voir l'anormal en un regard.** L'œil doit tomber sur le retard, l'impayé, le contrat non signé —
  sans lire les 233 chaînes de l'écran.
- **Des chiffres dignes de foi.** Un nombre sans son unité, ou un écart inexpliqué, détruit la
  confiance plus sûrement qu'un défaut de couleur.
- **Densité calme.** Beaucoup d'information, aucune bousculade : regroupement net, respirations
  régulières, séparateurs discrets.
- **Zéro état cassé.** Chargement, erreur, vide, partiel, extrême rendus comme des états voulus.
- **Cohérence.** Deux blocs qui disent la même chose doivent se ressembler.

**Ce que « premium » ne veut PAS dire :** changer la marque. L'identité actuelle — **grenat
`#8E1B2B`** en clair et **vert sombre / lime showroom `#c3ff2e` sur `#111318`** en sombre — est
verrouillée. Toute évolution de teinte passe par une proposition **avant/après**.

## 7. Hypothèses à valider (3 questions, aucune ne bloque)

Faute de pouvoir vous interroger (le formulaire de validation est resté sans réponse), ces points
sont posés en **hypothèses** ; la refonte avance sur la première option, réversible.

1. **Rôle principal visé** — hypothèse : l'`admin`/gérant (l'écran le plus complet). *Si le
   `comptable` est le vrai utilisateur quotidien, la hiérarchie change de centre de gravité.*
2. **Support dominant** — hypothèse : ordinateur de bureau / comptoir. *Le mobile dicterait une
   composition en pile dès le départ.*
3. **Priorité numéro un** — hypothèse : « voir l'exception » prime sur « lire le total ».
   *Si l'inverse, les KPI remontent et les listes d'actions passent en second.*

## 8. Anomalie constatée (consignée, non corrigée)

Les **libellés de rôle divergent** selon la source, et l'un d'eux ne correspond à aucun rôle :

| Source | `admin` | `agent` | `comptable` | Autre |
|---|---|---|---|---|
| `src/lib/permissions.ts:15,25,35` | Administrateur | Agent d'agence | Comptable | — |
| `src/lib/profile.ts:157-166` | Administrateur | Agent d'agence | Comptable | `Utilisateur` |
| `src/components/views/settings-view.tsx:33-35` | Administrateur | **Agent** | Comptable | — |
| `src/lib/cockpit/dashboard-demo.ts:493` | — | — | — | **« Gérant » / المسيّر** |

**« Gérant » n'existe que dans la fixture de démonstration** et **ne figure dans aucun rôle**
de `PERMISSIONS` (vérifié : une seule occurrence dans tout `src/`). Le chemin **live** affiche
`roleLabel(...)`.

**Portée :** c'est une divergence de **présentation**, pas un défaut de logique — le `403` de
`route.ts:49` reste correct. **Conséquence pratique importante :** toute capture du cockpit public
affichera « Gérant », qui est un **artefact de fixture**. À ne pas confondre avec le libellé réel.
*(Détail complet dans `A_VERIFIER.md`.)*
