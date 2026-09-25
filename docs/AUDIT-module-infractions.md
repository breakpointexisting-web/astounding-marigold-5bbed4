# Audit — Module « Infractions » (état existant, avant développement)

> Exigence §25 : audit écrit du système existant AVANT tout code. Aucun
> changement fonctionnel existant n'est entrepris par ce rapport.

## 1. Architecture constatée

- **Next.js 16 (App Router, Turbopack)** + **Prisma 6.19.3** (PostgreSQL).
- Authentification : **NextAuth (JWT, 30 j)** en provider credentials
  (`src/lib/auth.ts`) **+ jeton de session signé HMAC-SHA256**
  (`src/lib/session-token.ts`, cookie `atlas-session`, format
  `v1.<userId>.<role>.<ts>.<hmac>`).
- **Middleware** (`src/middleware.ts`) : protège pages ET `/api/**` —
  vérifie le jeton dans le **cookie** uniquement ; réponses JSON 401 pour
  `/api/*` ; blocage écritures cross-origin (CSRF). Routes publiques :
  `/api/auth/login|logout|me`, `/login`, `/demo`, assets.
- Garde d'accès API (`src/lib/api-auth.ts`) : `requireUser` /
  `requireAdmin` (+ extraction Bearer au niveau route).
- Permissions par rôle : `src/lib/permissions.ts` — rôles **admin /
  agent / comptable**.
- Audit existant : `src/lib/audit.ts` (`logAction`) → table **AuditLog**
  (userId, email, name, action, entity, entityId, entityLabel, details,
  ipAddress, createdAt).
- Notifications existantes : alimentées par `/api/dashboard`
  (`kpis`, `maintenanceDue`, `activeRentals`…) — la page dashboard et le
  badge du nav Maintenance en sont nourris (precedent à réutiliser).

## 2. Modèles Prisma existants (à réutiliser, sans duplication)

| Modèle | Champs utiles au module Infractions |
|---|---|
| `Vehicle` | `plate`, `brand`, `model`, `year`, `color`, `status`, `imageUrl`, `vin` |
| `Client` | `firstName`, `lastName`, `companyName`, `cin`, `licenseNumber`, `licenseExpiryDate`, `phone`, `email`, `kycStatus` |
| `Reservation` (le « contrat ») | `reference`, `vehicleId`, `clientId`, `startDate`, `endDate`, `actualStartDate/End`, `status`, `totalTTC` |
| `Invoice` | `number`, `totalTTC`, `paidAmount`, `paymentStatus`, `paidAt`, `reservationId` |
| `MaintenanceRecord` | precedent de badge « à traiter » dans le nav |
| `AuditLog` | journalisation des actions du module |
| `User` | rôle/acteurs (admin/agent/comptable) |

## 3. Conventions UI à respecter (DESIGN-SYSTEM.md)

- Design system existant (pas de nouveau design) : couleurs, cartes,
  badges de statut, tableaux, pagination, filtres — copiés des vues
  existantes (Flotte, Réservations, Factures, Maintenance).
- Navigation principale : onglets/onglet-level du hub (Dashboard, Flotte,
  Réservations, Clients, Factures, Maintenance) — l'entrée « Infractions »
  s'ajoute **à plat** avec un **badge dynamique** (même mécanique que le
  badge Maintenance, fourni par `/api/dashboard`).
- Responsive : cartes empilées sur mobile, aucun débordement horizontal.

## 4. Routes API existantes (inventaire)

`/api/auth/*`, `/api/vehicles`, `/api/clients`, `/api/reservations`,
`/api/invoices`, `/api/maintenance`, `/api/dashboard`, `/api/categories`,
`/api/audit`, `/api/accounting`, `/api/users`, `/api/calendar`,
`/api/settings`, `/api/backup`, `/api/site-public`.
Convention : route REST par entité + sous-routes d'action, `requireUser`
/`requireAdmin`, `logAction` sur chaque écriture, revalidation des pages
lorsque pertinent.

## 5. Modèles à AJOUTER (strictement additif)

1. **`Infraction`** — `reference` (unique, ex. INF-YYYY-####),
   `status` (enum, 10 états), `type`, `description`, `offenseDate`,
   `amount` (DZD/MAD selon devise existante — retenir la devise de la
   facturation existante), `dueDate`, `vehicleId` (relation Vehicle),
   `driverClientId` (relation Client, nullable → « conducteur à
   identifier »), `reservationId` (relation Reservation, nullable →
   « contrat »), `paymentStatus`/`amountPaid`/`paidAt`/`paymentReference`
   (lien vers le module financier existant, pas de 2ᵉ comptabilité),
   `tasrihDeclaration` (relation 1-1 TasrihDeclaration), `documents`,
   `createdAt/updatedAt`.
2. **`TasrihDeclaration`** — `infractionId` (unique), `status` (enum :
   NOT_REQUIRED, PENDING, PREPARED, DECLARED, FAILED, CANCELLED),
   `preparedAt`, `declaredAt`, `reference`, `notes`, `proofDocumentId`,
   `declaredById` (User), `history` via AuditLog.
3. **`InfractionDocument`** — `infractionId`, `name`, `url` (upload
   existing docs mechanism), `type` (AVIS, PREUVE_PAIEMENT,
   PREUVE_TASRIH, AUTRE), `uploadedById`, `createdAt`.

> Aucune table existante n'est modifiée, renommée ni supprimée.
> Migration strictement additif (create tables + indexes + FK).

## 6. Statuts et transitions (règles métier)

- **Infraction** : `NEW → DRIVER_IDENTIFICATION → TASRIH_PENDING →
  TASRIH_DECLARED → IN_REVIEW → (CONTESTED) → PAYMENT_PENDING → PAID →
  CLOSED` ; `CANCELLED` possible avant PAID. Labels FR : Nouvelle,
  Conducteur à identifier, Déclaration Tasrih en attente, Conducteur
  déclaré, En cours de traitement, Réclamation, Paiement en attente,
  Payée, Clôturée, Annulée.
- **Tasrih** (semi-manuel, **aucune** automatisation NARSA) :
  `NOT_REQUIRED` (exonéré) ou `PENDING` → action « Préparer » (regroupe
  auto plaque/véhicule/conducteur/CIN/permis/dates, statut `PREPARED`)
  → l'utilisateur déclare **sur le portail officiel** → action
  « Marquer comme déclaré » (référence + date + notes + preuve) →
  `DECLARED` (+ entrée AuditLog). **Jamais** `PREPARED` = envoyé.
- Abstraction `TasrihSaeqProvider` (`prepare`, `markDeclared`,
  `status`) avec implémentation actuelle `ManualTasrihProvider` ;
  `NarsaApiTasrihProvider` interchangeable plus tard **sans toucher**
  module/UI/DB.

## 7. Détection de contrat (règle imposée)

- Recherche des `Reservation` du véhicule dont la période couvre la
  date/heure de l'infraction.
- **Aucune auto-attribution si plusieurs correspondances** → état
  « Correspondance à confirmer » : l'utilisateur choisit le contrat dans
  la UI.

## 8. Alerts (réutilisation du système existant)

Tasrih en attente / à faire, conducteur non identifié, paiement proche
de l'échéance, action requise — exposés via `/api/dashboard` (section
infractions) comme le fait déjà `maintenanceDue`.

## 9. Risques identifiés et décisions

| # | Risque | Décision |
|---|---|---|
| R1 | Dupliquer la comptabilité | Liaison vers `Invoice`/comptable existant ; montant/payé/reste/référence affichés, pas de 2ᵉ module |
| R2 | Auto-attribution de contrat ambiguë | Confirmation manuelle obligatoire (plusieurs matches) |
| R3 | Faux « Tasrih envoyé » | Confirmation explicite utilisateur ; provider manuel |
| R4 | Rupture du design system | Composants/styles copiés des vues existantes |
| R5 | Permission trop large | Réutilisation `permissions.ts` ; seules les actions créées si absentes |
| R6 | Audit manquant | `logAction` sur chaque transition/action majeure |
| R7 | Rupture mobile | Audit responsive des nouvelles pages |
| R8 | Sécrets NARSA dans le futur | Env server-side, jamais en clair/DB/logs (règle posée) |

## 10. Plan de développement (P1 → P11)

1. **P1** Schéma Prisma additif + migration.
2. **P2** `src/lib/infractions.ts` : statuts, labels FR, transitions
   autorisées, helper détection contrat.
3. **P3** Provider Tasrih (`src/lib/tasrih/` : interface + manuel).
4. **P4** Routes API CRUD + actions (préparer/déclarer tasrih, payer,
   confirmer contrat, documents).
5. **P5** Page liste + filtres + pagination + tri.
6. **P6** Page détail (sections véhicule/conducteur/contrat/tasrih/
   documents/paiement/historique).
7. **P7** Modal création (détection contrat, choix conducteur).
8. **P8** KPI dashboard + section infractions dans `/api/dashboard` +
   badge nav.
9. **P9** Permissions + audit sur chaque action.
10. **P10** Responsive pass.
11. **P11** Tests (≥15) + vérification régression de tout le socle.
