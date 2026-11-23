"use client";

import { useState } from "react";
import { DashboardView } from "@/components/views/dashboard-view";
import { FleetManagementView } from "@/components/views/fleet-management-view";
import { ReservationsView } from "@/components/views/reservations-view";
import { ClientsView } from "@/components/views/clients-view";
import { InvoicesView } from "@/components/views/invoices-view";
import { MaintenanceView } from "@/components/views/maintenance-view";
import { SinistresView } from "@/components/views/sinistres-view";
import { TasrihView } from "@/components/views/tasrih-view";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { AppShellSidebar } from "@/components/shared/app-shell";
import { AppHeaderChromeProvider } from "@/components/shared/app-header";
import { Button } from "@/components/ui/button";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { NotificationsMenu } from "@/components/shared/notifications-menu";
import { UserMenu, type MenuUser } from "@/components/shared/user-menu";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "@/lib/sonner-util";
import { buildNotifications, NEW_RESERVATION_WINDOW_DAYS } from "@/lib/notifications";
import { buildReservationsByStatus } from "@/lib/constants";
import * as M from "./mock-data";

/* ============================================================
   Aperçu de conception — page de démonstration hors base de données.
   Les composants réels sont rendus, alimentés par db/export/*.json
   via un stub de fetch. À retirer avant la mise en production.
   ============================================================ */

type Resp = { ok: boolean; status: number; json: () => Promise<unknown> };
const okJson = (data: unknown, status = 200): Resp => ({ ok: status < 400, status, json: async () => data });

const sum = (arr: Array<Record<string, unknown>>, key: string) =>
  arr.reduce((s, e) => s + (Number(e[key]) || 0), 0);

/* ---- Recalage temporel de l'aperçu (démo uniquement) ------------------
   L'export figé date du 06/09/2026 : sans recalage, toutes les échéances
   apparaissent périmées et aucune réservation n'est « nouvelle ». On
   décale donc l'ensemble des dates pour qu'elles restent vivantes, et on
   étale les dates de création des réservations sur les derniers jours
   afin d'illustrer le tri « nouvelles d'abord ». */
const DEMO_REFERENCE = Date.parse("2026-09-06T08:16:30.521Z");
const DEMO_OFFSET = Date.now() - DEMO_REFERENCE;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const HOUR = 60 * 60 * 1000;

function shiftDates<T>(value: T): T {
  if (typeof value === "string") {
    return (ISO_DATE.test(value)
      ? new Date(Date.parse(value) + DEMO_OFFSET).toISOString()
      : value) as unknown as T;
  }
  if (Array.isArray(value)) return value.map((v) => shiftDates(v)) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = shiftDates(v);
    return out as unknown as T;
  }
  return value;
}

type DemoReservation = Record<string, any> & { createdAt: string; status: string };

/**
 * Démo de réservation : 19 dossiers, avec la répartition présentée dans la
 * maquette (2 à traiter, 10 confirmés, 6 en cours, 1 terminé). Les véhicules,
 * clients et montants restent dérivés des fixtures de l'application.
 */
const BASE_RESERVATIONS = (shiftDates(M.RESERVATIONS) as DemoReservation[])
  .slice()
  .sort((a, b) => String(a.reference).localeCompare(String(b.reference)));
const DEMO_STATUS_SEQUENCE = [
  "pending", "pending",
  ...Array.from({ length: 10 }, () => "confirmed"),
  ...Array.from({ length: 6 }, () => "active"),
  "completed",
];
const RESERVATIONS: DemoReservation[] = DEMO_STATUS_SEQUENCE.map((status, index) => {
  const base = BASE_RESERVATIONS[index % BASE_RESERVATIONS.length];
  const sourceVehicle = base.vehicle as Record<string, any>;
  const vehicle = index === 0
    ? { ...sourceVehicle, brand: "Peugeot", model: "208", plate: "24680-L-856" }
    : index === 1
      ? { ...sourceVehicle, brand: "Opel", model: "Corsa", plate: "13579-P-4" }
      : sourceVehicle;
  const client = base.client as Record<string, any>;
  const days = index === 0 ? 16 : index === 1 ? 5 : 3 + (index % 8);
  const startOffsetDays = index === 0 ? 0 : index === 1 ? 4 : index >= 12 && index <= 17 ? -1 : index === 18 ? -12 : 5 + index;
  const start = new Date(Date.UTC(2026, 9, 7 + startOffsetDays, 10, 0, 0));
  const end = new Date(start.getTime() + days * 24 * HOUR);
  const dailyPriceHT = Number(base.dailyPriceHT) || 320;
  const subtotalHT = dailyPriceHT * days;
  const tvaAmount = Math.round(subtotalHT * 0.2);
  const createdAt = index === 0
    ? new Date(Date.now() - 47 * HOUR).toISOString()
    : new Date(Date.now() - (3 + index * 2) * 24 * HOUR).toISOString();

  return {
    ...base,
    id: index < BASE_RESERVATIONS.length ? base.id : `${base.id}-demo-${index}`,
    reference: `RES-2026-${String(index + 1).padStart(4, "0")}`,
    status,
    vehicle,
    client,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    days,
    dailyPriceHT,
    subtotalHT,
    tvaAmount,
    totalTTC: subtotalHT,
    depositAmount: Number(base.depositAmount) || dailyPriceHT * 2,
    createdAt,
    updatedAt: createdAt,
  };
});

const MAINTENANCE = shiftDates(M.MAINTENANCE) as Array<Record<string, unknown>>;
const VEHICLES = shiftDates(M.VEHICLES) as Array<Record<string, unknown>>;
const DASHBOARD = shiftDates(M.DASHBOARD) as Record<string, unknown>;

const newSince = Date.now() - NEW_RESERVATION_WINDOW_DAYS * 24 * HOUR;
const DEMO_DASHBOARD = {
  ...DASHBOARD,
  // Répartition par statut : même forme que /api/dashboard — tous les
  // statuts du cycle de vie, même à 0, pour une légende complète.
  reservationsByStatus: buildReservationsByStatus(
    RESERVATIONS.reduce<Record<string, number>>((acc, r) => {
      acc[r.status] = (acc[r.status] ?? 0) + 1;
      return acc;
    }, {})
  ),
  // Nouvelles réservations : les plus récentes d'abord, avec leurs dates.
  recentReservations: RESERVATIONS.filter((r) => r.status !== "cancelled").slice(0, 8),
  newReservationsCount: RESERVATIONS.filter(
    (r) => r.status !== "cancelled" && Date.parse(r.createdAt) >= newSince
  ).length,
  pendingToConfirm: RESERVATIONS.filter((r) => r.status === "pending").length,
};

function demoNotifications() {
  const now = new Date();
  const notifications = buildNotifications(
    {
      reservations: RESERVATIONS as never,
      maintenance: MAINTENANCE.filter((m) =>
        ["scheduled", "in_progress"].includes(String(m.status))
      ) as never,
      unpaid: {
        count: RESERVATIONS.filter((r) => r.paymentStatus === "unpaid" && r.status !== "cancelled").length,
        total: RESERVATIONS.filter((r) => r.paymentStatus === "unpaid" && r.status !== "cancelled")
          .reduce((s, r) => s + Number(r.totalTTC || 0), 0),
        lastCreatedAt: RESERVATIONS.find((r) => r.paymentStatus === "unpaid")?.createdAt ?? null,
      },
    },
    now
  );
  return {
    notifications,
    counts: {
      total: notifications.length,
      new: notifications.filter((n) => n.group === "new").length,
      alerts: notifications.filter((n) => n.group === "alert").length,
    },
    generatedAt: now.toISOString(),
  };
}
/** Compte fictif du menu utilisateur (aperçu : aucune session réelle). */
const DEMO_USER: MenuUser = {
  id: "demo-admin",
  email: "ahmed@ahmed-red-cars.ma",
  name: "Ahmed Bennani",
  role: "admin",
  agency: "Casablanca",
  lastLoginAt: new Date(Date.now() - 3 * HOUR).toISOString(),
  createdAt: new Date(Date.now() - 400 * 24 * HOUR).toISOString(),
  updatedAt: new Date(Date.now() - 3 * HOUR).toISOString(),
};

/* ---- Sinistres (démo) — mêmes formes que /api/sinistres ---------------- */
const iso = (offsetDays: number, hour = 10) => {
  const d = new Date(Date.now() + offsetDays * 86400000);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
};

const DEMO_SINISTRE_OPTIONS = {
  vehicles: [
    { id: "veh-1", plate: "12345-A-6", brand: "Dacia", model: "Logan" },
    { id: "veh-2", plate: "24680-B-1", brand: "Peugeot", model: "208" },
    { id: "veh-3", plate: "13579-C-9", brand: "Hyundai", model: "Tucson" },
  ],
  assureurs: [
    { id: "ass-1", nom: "Wafa Assurance", nomAr: "وفا للتأمين" },
    { id: "ass-2", nom: "RMA Watanya", nomAr: "الوكالة الوطنية للتأمين" },
  ],
  agence: { nom: "AHMED RED CARS", ville: "Casablanca", telephone: "+212 522 000 000", email: "contact@ahmedredcars.ma" },
};

const DEMO_SINISTRES = [
  {
    id: "sin-1", reference: "SIN-2026-014", statut: "declare_assureur", type: "collision",
    dateHeure: iso(-9, 16), dateDeclaration: iso(-7), ville: "Casablanca", blesses: false,
    montantEstime: 12500, responsabilite: "non_responsable", canalDeclaration: "whatsapp",
    vehicleId: "veh-1", assureurId: "ass-1",
    vehicle: DEMO_SINISTRE_OPTIONS.vehicles[0],
    assureur: DEMO_SINISTRE_OPTIONS.assureurs[0],
    immobilisationDebut: iso(-8), immobilisationFinPrevue: iso(2),
    constatSigneLe: iso(-9), reservationsImpactees: 1,
    description: "Choc arrière à l'arrêt, feu arrière droit cassé.",
    historique: [],
    client: { firstName: "Youssef", lastName: "El Amrani" },
  },
  {
    id: "sin-2", reference: "SIN-2026-015", statut: "expertise", type: "bris_glace",
    dateHeure: iso(-4, 11), dateDeclaration: iso(-3), ville: "Rabat", blesses: false,
    montantEstime: 2800, responsabilite: "a_determiner", canalDeclaration: "email",
    vehicleId: "veh-2", assureurId: "ass-2",
    vehicle: DEMO_SINISTRE_OPTIONS.vehicles[1],
    assureur: DEMO_SINISTRE_OPTIONS.assureurs[1],
    immobilisationDebut: null, immobilisationFinPrevue: null,
    constatSigneLe: null, reservationsImpactees: 0,
    description: "Pare-brise fissuré par un gravillon sur la voie rapide.",
    historique: [],
    client: { firstName: "Salma", lastName: "Benjelloun" },
  },
  {
    id: "sin-3", reference: "SIN-2026-011", statut: "litige", type: "collision",
    dateHeure: iso(-38, 9), dateDeclaration: iso(-36), ville: "Mohammedia", blesses: true,
    montantEstime: 48000, responsabilite: "partagee", canalDeclaration: "courrier",
    vehicleId: "veh-3", assureurId: "ass-1",
    vehicle: DEMO_SINISTRE_OPTIONS.vehicles[2],
    assureur: DEMO_SINISTRE_OPTIONS.assureurs[0],
    immobilisationDebut: iso(-37), immobilisationFinPrevue: iso(-5),
    constatSigneLe: iso(-38), reservationsImpactees: 2,
    description: "Collision intersection, désaccord sur la priorité.",
    historique: [],
    client: { firstName: "Karim", lastName: "Idrissi" },
  },
  {
    id: "sin-4", reference: "SIN-2026-006", statut: "indemnise", type: "vandalisme",
    dateHeure: iso(-60, 20), dateDeclaration: iso(-58), ville: "Casablanca", blesses: false,
    montantEstime: 6400, responsabilite: "responsable", canalDeclaration: "portail",
    vehicleId: "veh-2", assureurId: "ass-2",
    vehicle: DEMO_SINISTRE_OPTIONS.vehicles[1],
    assureur: DEMO_SINISTRE_OPTIONS.assureurs[1],
    immobilisationDebut: null, immobilisationFinPrevue: null,
    constatSigneLe: null, reservationsImpactees: 0,
    description: "Rétroviseur arraché, rayures portière gauche.",
    historique: [],
    client: { firstName: "Nadia", lastName: "Chraibi" },
  },
];

/* ---- Déclarations préalables Tasrih (démo) — formes des routes API ------ */
const DEMO_TASRIH_PORTAL = { portalUrl: "https://portail.tasrih.example", attentionWindowHours: 24 };

const DEMO_PRE_DECLARATIONS = {
  items: [
    { id: "pd-1", status: "A_DECLARER", reservationId: "res-101", reference: "RES-1042",
      reservation: { id: "res-101", reference: "RES-1042" },
      startDate: iso(0, 9), periodStart: iso(0), periodEnd: iso(3), periodNeedsUpdate: false,
      externalRef: null, vehicle: DEMO_SINISTRE_OPTIONS.vehicles[0],
      client: { firstName: "Salma", lastName: "Benjelloun" } },
    { id: "pd-2", status: "ACTIVE", reservationId: "res-102", reference: "RES-1043",
      reservation: { id: "res-102", reference: "RES-1043" },
      startDate: iso(-2, 14), periodStart: iso(-2), periodEnd: iso(5), periodNeedsUpdate: true,
      externalRef: "TS-88231", vehicle: DEMO_SINISTRE_OPTIONS.vehicles[1],
      client: { companyName: "Atlas Logistics SARL" } },
    { id: "pd-3", status: "EN_ATTENTE_TRANSMISSION", reservationId: "res-103", reference: "RES-1044",
      reservation: { id: "res-103", reference: "RES-1044" },
      startDate: iso(1, 8), periodStart: iso(1), periodEnd: iso(4), periodNeedsUpdate: false,
      externalRef: null, vehicle: DEMO_SINISTRE_OPTIONS.vehicles[2],
      client: { firstName: "Karim", lastName: "Idrissi" } },
    { id: "pd-4", status: "REJETEE", reservationId: "res-104", reference: "RES-1031",
      reservation: { id: "res-104", reference: "RES-1031" },
      startDate: iso(-12, 10), periodStart: iso(-12), periodEnd: iso(-9), periodNeedsUpdate: false,
      externalRef: "TS-87900", vehicle: DEMO_SINISTRE_OPTIONS.vehicles[0],
      client: { firstName: "Nadia", lastName: "Chraibi" } },
    { id: "pd-5", status: "CLOTUREE", reservationId: "res-105", reference: "RES-0987",
      reservation: { id: "res-105", reference: "RES-0987" },
      startDate: iso(-30, 10), periodStart: iso(-30), periodEnd: iso(-27), periodNeedsUpdate: false,
      externalRef: "TS-87112", vehicle: DEMO_SINISTRE_OPTIONS.vehicles[1],
      client: { firstName: "Omar", lastName: "Tazi" } },
  ],
  counts: { A_DECLARER: 1, EN_ATTENTE_TRANSMISSION: 1, ACTIVE: 1, REJETEE: 1, CLOTUREE: 1, ANNULEE: 0 },
  attention: [],
  settings: DEMO_TASRIH_PORTAL,
};

const DEMO_TASRIH_VEHICLES = {
  items: [
    { id: "tv-1", plate: "12345-A-6", brand: "Dacia", model: "Logan", year: 2023,
      vin: "UU1HSDCEN66123456", status: "available",
      plateNumber: "12345", plateLetterAr: "أ", plateWilaya: "6",
      tasrihContractType: "LOCATION", firstRegistrationDate: iso(-700), mutationDate: null,
      tasrihPurchaseDate: iso(-700), contractStart: iso(-650), contractEnd: iso(115),
      tasrihVehicleStatus: "ACCEPTE", tasrihRejectReason: null, portalPlate: "12345أ6",
      completeness: { complete: true, missing: [], invalid: [], missingLabels: [] } },
    { id: "tv-2", plate: "24680-B-1", brand: "Peugeot", model: "208", year: 2024,
      vin: null, status: "rented",
      plateNumber: "24680", plateLetterAr: "ب", plateWilaya: "1",
      tasrihContractType: "LOCATION", firstRegistrationDate: iso(-380), mutationDate: null,
      tasrihPurchaseDate: iso(-380), contractStart: iso(-300), contractEnd: iso(65),
      tasrihVehicleStatus: "A_AJOUTER", tasrihRejectReason: null, portalPlate: "24680ب1",
      completeness: { complete: false, missing: ["vin"], invalid: [], missingLabels: ["N° de châssis (VIN)"] } },
    { id: "tv-3", plate: "13579-C-9", brand: "Hyundai", model: "Tucson", year: 2022,
      vin: "TMAJ2813C3J987654", status: "maintenance",
      plateNumber: "13579", plateLetterAr: "ج", plateWilaya: "9",
      tasrihContractType: "LOCATION", firstRegistrationDate: iso(-1100), mutationDate: iso(-200),
      tasrihPurchaseDate: iso(-1100), contractStart: iso(-1000), contractEnd: iso(-30),
      tasrihVehicleStatus: "REJETE", tasrihRejectReason: "Carte grise expirée sur le portail",
      portalPlate: "13579ج9",
      completeness: { complete: true, missing: [], invalid: [], missingLabels: [] } },
  ],
  counts: { byStatus: { A_AJOUTER: 1, AJOUTE: 0, ACCEPTE: 1, REJETE: 1 }, complete: 2, incomplete: 1 },
  settings: DEMO_TASRIH_PORTAL,
  canEdit: true,
  canExport: true,
};

function mockFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Resp> {
  const url = typeof input === "string" ? input : (input as { url: string }).url;
  const u = new URL(url, "http://localhost");
  const p = u.pathname;
  const q = (k: string) => u.searchParams.get(k);

  // Les décisions de statut et la suppression restent interactives dans la démo.
  if (init?.method === "PUT" || init?.method === "DELETE") {
    const reservationMatch = p.match(/^\/api\/reservations\/([^/]+)$/);
    if (reservationMatch) {
      const index = RESERVATIONS.findIndex((reservation) => reservation.id === reservationMatch[1]);
      if (index >= 0 && init.method === "PUT") {
        let update: Record<string, unknown> = {};
        try { update = JSON.parse(String(init.body || "{}")); } catch {}
        RESERVATIONS[index] = { ...RESERVATIONS[index], ...update, updatedAt: new Date().toISOString() };
        return Promise.resolve(okJson(RESERVATIONS[index]));
      }
      if (index >= 0 && init.method === "DELETE") {
        RESERVATIONS.splice(index, 1);
        return Promise.resolve(okJson({ ok: true }));
      }
    }
  }

  // Autres mutations : succès simulé (l'aperçu ne persiste pas ces données).
  if (init?.method && init.method !== "GET") {
    // Profil : on renvoie la forme réelle pour que le menu utilisateur se
    // comporte comme en production (toasts, rafraîchissement du bandeau).
    if (p === "/api/profile") return Promise.resolve(okJson({ user: DEMO_USER, hasAvatar: false }));
    if (p === "/api/profile/avatar") {
      return Promise.resolve(okJson({ user: DEMO_USER, hasAvatar: init.method === "POST" }));
    }
    return Promise.resolve(okJson({ ok: true }));
  }

  if (p === "/api/profile") return Promise.resolve(okJson({ user: DEMO_USER, hasAvatar: false }));

  if (p === "/api/dashboard") return Promise.resolve(okJson(DEMO_DASHBOARD));
  if (p === "/api/notifications") return Promise.resolve(okJson(demoNotifications()));
  if (p === "/api/expenses/summary") return Promise.resolve(okJson(M.EXPENSES_SUMMARY));
  if (p === "/api/accounting") return Promise.resolve(okJson(M.ACCOUNTING));
  if (p === "/api/categories") return Promise.resolve(okJson(M.CATEGORIES));

  if (p === "/api/vehicles") {
    const cat = q("categoryId");
    const list = cat && cat !== "all" ? VEHICLES.filter((v) => v.categoryId === cat) : VEHICLES;
    return Promise.resolve(okJson(list.map((vehicle) => ({
      ...vehicle,
      reservations: RESERVATIONS.filter((reservation) => reservation.vehicleId === vehicle.id && reservation.status === "active")
        .slice(0, 1)
        .map(({ status, endDate }) => ({ status, endDate })),
    }))));
  }
  let m = p.match(/^\/api\/vehicles\/([^/]+)$/);
  if (m) {
    const vehicle = VEHICLES.find((item) => item.id === m![1]);
    return Promise.resolve(okJson(vehicle ? {
      ...vehicle,
      reservations: RESERVATIONS.filter((reservation) => reservation.vehicleId === vehicle.id),
    } : null));
  }
  m = p.match(/^\/api\/vehicles\/([^/]+)\/expenses$/);
  if (m) {
    const list = M.EXPENSES.filter((e) => e.vehicleId === m![1]);
    return Promise.resolve(okJson({
      expenses: list,
      totalHT: sum(list, "amountHT"),
      totalTTC: sum(list, "amountTTC"),
      count: list.length,
    }));
  }

  if (p === "/api/reservations") {
    let list = RESERVATIONS;
    const clientId = q("clientId");
    const vehicleId = q("vehicleId");
    const status = q("status");
    const sort = q("sort") ?? "recent";
    const search = q("search")?.toLowerCase();
    if (clientId) list = list.filter((r) => r.clientId === clientId);
    if (vehicleId) list = list.filter((r) => r.vehicleId === vehicleId);
    if (status && status !== "all") list = list.filter((r) => r.status === status);
    if (search) list = list.filter((r) =>
      `${r.reference} ${(r.client as any)?.firstName ?? ""} ${(r.client as any)?.lastName ?? ""} ${(r.vehicle as any)?.plate ?? ""}`.toLowerCase().includes(search)
    );
    // Même ordre que l'API : nouvelles réservations d'abord par défaut.
    const ts = (v: unknown) => Date.parse(String(v));
    list = [...list].sort((a, b) => {
      switch (sort) {
        case "start_asc": return ts(a.startDate) - ts(b.startDate);
        case "start_desc": return ts(b.startDate) - ts(a.startDate);
        case "end_asc": return ts(a.endDate) - ts(b.endDate);
        case "amount_desc": return Number(b.totalTTC) - Number(a.totalTTC);
        default: return ts(b.createdAt) - ts(a.createdAt);
      }
    });
    return Promise.resolve(okJson(list));
  }
  m = p.match(/^\/api\/reservations\/([^/]+)$/);
  if (m) return Promise.resolve(okJson(RESERVATIONS.find((r) => r.id === m![1]) || null));

  if (p === "/api/clients") {
    let list = M.CLIENTS;
    const search = q("search")?.toLowerCase();
    if (search) list = list.filter((c) =>
      `${c.firstName} ${c.lastName} ${c.companyName ?? ""} ${c.email ?? ""}`.toLowerCase().includes(search)
    );
    return Promise.resolve(okJson(list));
  }
  if (p === "/api/clients/blacklisted") return Promise.resolve(okJson(M.CLIENTS.filter((c) => c.blacklisted)));

  if (p === "/api/invoices") {
    let list = M.INVOICES;
    const status = q("status");
    if (status && status !== "all") list = list.filter((i) => i.status === status);
    return Promise.resolve(okJson(list));
  }

  if (p === "/api/maintenance") {
    let list = MAINTENANCE;
    const status = q("status");
    if (status && status !== "all") list = list.filter((r) => r.status === status);
    return Promise.resolve(okJson(list));
  }

  /* --- Sinistres (démo) : mêmes filtres que la route réelle --- */
  if (p === "/api/sinistres/options") return Promise.resolve(okJson(DEMO_SINISTRE_OPTIONS));
  if (p === "/api/sinistres") {
    let list = DEMO_SINISTRES;
    const statut = q("statut");
    const vehicleId = q("vehicleId");
    const assureurId = q("assureurId");
    const search = q("q")?.toLowerCase();
    if (statut && statut !== "all") list = list.filter((s) => s.statut === statut);
    if (vehicleId && vehicleId !== "all") list = list.filter((s) => s.vehicleId === vehicleId);
    if (assureurId && assureurId !== "all") list = list.filter((s) => s.assureurId === assureurId);
    if (search) list = list.filter((s) =>
      `${s.reference} ${s.vehicle.brand} ${s.vehicle.model} ${s.vehicle.plate} ${s.ville}`.toLowerCase().includes(search)
    );
    return Promise.resolve(okJson(list));
  }
  {
    const m = p.match(/^\/api\/sinistres\/([^/]+)$/);
    if (m) return Promise.resolve(okJson(DEMO_SINISTRES.find((s) => s.id === m![1]) || null));
  }

  /* --- Déclarations préalables Tasrih (démo) --- */
  if (p === "/api/tasrih/pre-declarations") {
    const status = q("status");
    const search = q("search")?.toLowerCase();
    let items = DEMO_PRE_DECLARATIONS.items;
    if (status && status !== "all") items = items.filter((d) => d.status === status);
    if (search) items = items.filter((d) =>
      `${d.reference} ${d.externalRef ?? ""} ${(d.client as any)?.firstName ?? ""} ${(d.client as any)?.lastName ?? ""} ${(d.client as any)?.companyName ?? ""} ${d.vehicle.plate}`.toLowerCase().includes(search)
    );
    return Promise.resolve(okJson({ ...DEMO_PRE_DECLARATIONS, items }));
  }
  if (p === "/api/tasrih/vehicles") {
    const status = q("status");
    const completeness = q("completeness");
    const search = q("search")?.toLowerCase();
    let items = DEMO_TASRIH_VEHICLES.items;
    if (status && status !== "all") items = items.filter((v) => v.tasrihVehicleStatus === status);
    if (completeness === "complete") items = items.filter((v) => v.completeness.complete);
    if (completeness === "incomplete") items = items.filter((v) => !v.completeness.complete);
    if (search) items = items.filter((v) =>
      `${v.plate} ${v.brand} ${v.model} ${v.vin ?? ""}`.toLowerCase().includes(search)
    );
    return Promise.resolve(okJson({ ...DEMO_TASRIH_VEHICLES, items }));
  }

  return Promise.resolve(okJson({ error: `mock non implémenté: ${p}` }, 404));
}

if (typeof window !== "undefined") {
  window.fetch = mockFetch as unknown as typeof fetch;
}

const TABS = [
  { id: "dashboard", label: "Tableau de bord", icon: "dashboard", group: "nav.group.overview" },
  { id: "vehicles", label: "Flotte", icon: "vehicle", group: "nav.group.overview" },
  { id: "reservations", label: "Réservations", icon: "reservation", group: "nav.group.operations" },
  { id: "clients", label: "Clients", icon: "client", group: "nav.group.operations" },
  { id: "invoices", label: "Factures", icon: "invoice", group: "nav.group.finance" },
  { id: "maintenance", label: "Maintenance", icon: "maintenance", group: "nav.group.operations" },
  { id: "sinistres", label: "Sinistres", icon: "claims", group: "nav.group.finance" },
  { id: "tasrih", label: "Déclarations préalables", icon: "tasrih", group: "nav.group.management" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const DEMO_GROUPS = [
  { key: "nav.group.overview", label: "Vue d'ensemble" },
  { key: "nav.group.operations", label: "Opérations" },
  { key: "nav.group.finance", label: "Finance" },
  { key: "nav.group.management", label: "Gestion" },
];

export default function DemoPage() {
  const [tab, setTab] = useState<TabId>("vehicles");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [fleetReservationIntent, setFleetReservationIntent] = useState<{ vehicleId: string; nonce: number } | null>(null);

  const activeLabel = TABS.find((t) => t.id === tab)?.label ?? "";

  return (
    <AppHeaderChromeProvider
      value={{
        title: activeLabel,
        onMenu: () => setMobileOpen(true),
      }}
    >
    <div className="app-shell flex h-dvh overflow-hidden bg-surface-canvas">
      <AppShellSidebar
        items={TABS.map((t) => ({
          id: t.id,
          label: t.label,
          icon: t.icon as AppIconName,
          group: t.group,
          badge: t.id === "maintenance" ? 1 : t.id === "tasrih" ? 0 : 0,
          alert: t.id === "maintenance",
        }))}
        groups={DEMO_GROUPS}
        activeId={tab}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onNavigate={(id) => { setTab(id as TabId); setMobileOpen(false); }}
        onCloseMobile={() => setMobileOpen(false)}
        onToggleCollapsed={() => setCollapsed((v) => !v)}
        brand={
          <>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-surface-card">
              <img src="/logo-agence.png" alt="AHMED RED CARS" className="h-full w-full object-cover" />
            </div>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[13px] font-semibold tracking-tight text-text-title">
                  AHMED <span className="text-brand">RED</span> CARS
                </p>
                <p className="mt-0.5 truncate text-[10px] font-medium uppercase tracking-[0.07em] text-text-muted">
                  Aperçu de conception
                </p>
              </div>
            )}
          </>
        }
        preferences={
          <div className="flex h-10 items-center gap-2 rounded-control px-1 text-text-subtitle">
            <ThemeToggle className="!text-text-muted" />
            <span className="text-[13px] font-medium">Thème</span>
          </div>
        }
      />

      <div className="flex h-dvh min-w-0 flex-1 flex-col overflow-hidden">
        {/* ---- BARRE DU HAUT ---- */}
        <header className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center gap-2 border-b border-border bg-surface-card px-3 lg:h-16 lg:gap-4 lg:px-6">
          <Button variant="ghost" size="icon" className="h-9 w-9 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Ouvrir le menu">
            <AppIcon name="menu" size="md" />
          </Button>
          <div className="hidden min-w-0 items-center gap-1.5 text-[13px] lg:flex">
            <span className="truncate font-medium text-text-muted">AHMED RED CARS</span>
            <AppIcon name="chevron-right" size="sm" className="shrink-0 text-text-disabled" />
            <span className="truncate font-semibold text-text-title">{activeLabel}</span>
          </div>
          <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-text-title lg:hidden">{activeLabel}</p>
          <div className="hidden w-[260px] shrink-0 md:block">
            <div className="flex h-9 items-center gap-2 rounded-control border border-border bg-surface-secondary px-2.5 text-[13px] text-text-muted">
              <AppIcon name="search" size="sm" />
              <span className="truncate">Rechercher…</span>
              <span className="ms-auto rounded-sm border border-border bg-surface-card px-1.5 py-0.5 text-[10px] font-medium text-text-muted">⌘K</span>
            </div>
          </div>
          <div className="flex flex-1 items-center justify-end gap-1.5 lg:flex-none">
            <NotificationsMenu onNavigate={(t) => setTab(t as TabId)} />
            <div className="hidden items-center gap-1.5 sm:flex">
              <ThemeToggle />
            </div>
            <UserMenu
              user={DEMO_USER}
              onSignedOut={() => toast.info("Déconnexion simulée", { description: "Aperçu de conception : aucune session réelle." })}
              className="relative z-10 max-md:ms-1 max-md:h-10 max-md:w-10 max-md:justify-center"
            />
          </div>
        </header>

        {/* ---- ZONE DE CONTENU ---- */}
        <main className="min-h-0 flex-1 overflow-auto p-3 pb-[calc(8rem+env(safe-area-inset-bottom,0px))] lg:p-6 lg:pb-6">
          {tab === "dashboard" && <DashboardView onNavigate={(t) => setTab(t as TabId)} />}
          {tab === "vehicles" && <FleetManagementView onCreateReservation={(vehicleId) => { setFleetReservationIntent({ vehicleId, nonce: Date.now() }); setTab("reservations"); }} />}
          {tab === "reservations" && <ReservationsView createForVehicle={fleetReservationIntent} onCreateForVehicleHandled={() => setFleetReservationIntent(null)} />}
          {tab === "clients" && <ClientsView />}
          {tab === "invoices" && <InvoicesView />}
          {tab === "maintenance" && <MaintenanceView />}
          {tab === "sinistres" && <SinistresView />}
          {tab === "tasrih" && <TasrihView />}
        </main>
      </div>

      <Toaster />
    </div>
    </AppHeaderChromeProvider>
  );
}
