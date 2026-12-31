import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  guard: vi.fn(),
  audit: vi.fn(),
  notify: vi.fn(),
  tx: {
    vehicle: { findUnique: vi.fn(), delete: vi.fn() },
    reservation: { findFirst: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn() },
    maintenanceRecord: { deleteMany: vi.fn() },
    client: { findUnique: vi.fn(), delete: vi.fn() },
    sinistre: { findFirst: vi.fn(), deleteMany: vi.fn() },
    infraction: { findFirst: vi.fn(), deleteMany: vi.fn() },
    tasrihPreDeclaration: { findFirst: vi.fn(), deleteMany: vi.fn() },
  },
}));

vi.mock("@/lib/db", () => ({
  db: { ...mocks.tx, $transaction: (fn: (tx: typeof mocks.tx) => unknown) => fn(mocks.tx) },
}));
vi.mock("@/lib/api-auth", () => ({ requireAdmin: mocks.guard }));
vi.mock("@/lib/audit", () => ({ logAction: mocks.audit }));
vi.mock("@/lib/site-revalidate", () => ({ notifySitePublic: mocks.notify }));

import { DELETE as removeVehicle } from "@/app/api/vehicles/[id]/route";
import { DELETE as removeClient } from "@/app/api/clients/[id]/route";
import { DELETE as removeRental } from "@/app/api/reservations/[id]/route";
import { DELETE as removeClaim } from "@/app/api/sinistres/[id]/route";
import { DELETE as removeInfraction } from "@/app/api/infractions/[id]/route";
import { DELETE as removeTasrih } from "@/app/api/tasrih/pre-declarations/[id]/route";

const request = (force = false) => new NextRequest(`http://localhost/api/test/doc${force ? "?force=1" : ""}`, { method: "DELETE" });
const params = { params: Promise.resolve({ id: "doc" }) };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.guard.mockResolvedValue({ ok: true, user: { role: "admin", agency: "test-agency" } });
});

function vehicleCounts(overrides = {}) {
  mocks.tx.vehicle.findUnique.mockResolvedValue({ id: "doc", _count: {
    reservations: 0, maintenanceRecords: 0, rentalPayments: 0, expenses: 0,
    sinistres: 0, infractions: 0, policesAssurance: 0, tasrihPreDeclarations: 0, ...overrides,
  } });
}

describe("suppression dans la flotte", () => {
  it("refuse même avec force quand des dossiers indépendants existent", async () => {
    vehicleCounts({ sinistres: 1, infractions: 2, policesAssurance: 1 });
    const result = await removeVehicle(request(true), params);
    expect(result.status).toBe(409);
    const data = await result.json();
    expect(data.code).toBe("PROTECTED_RECORDS");
    expect(data.error).toContain("1 sinistre(s), 2 infraction(s), 1 police(s)");
    expect(mocks.tx.vehicle.delete).not.toHaveBeenCalled();
    expect(mocks.tx.reservation.deleteMany).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it("demande une confirmation avant de supprimer les éléments liés autorisés", async () => {
    vehicleCounts({ maintenanceRecords: 2, expenses: 1 });
    expect((await removeVehicle(request(), params)).status).toBe(409);
    expect(mocks.tx.vehicle.delete).not.toHaveBeenCalled();
    expect((await removeVehicle(request(true), params)).status).toBe(200);
    expect(mocks.tx.maintenanceRecord.deleteMany).toHaveBeenCalledWith({ where: { vehicleId: "doc" } });
    expect(mocks.notify).toHaveBeenCalledWith("vehicle.delete");
  });

  it("ne supprime pas les réservations protégées d’un véhicule", async () => {
    vehicleCounts({ reservations: 1 });
    mocks.tx.reservation.findFirst.mockResolvedValue({ id: "r1" });
    expect((await removeVehicle(request(true), params)).status).toBe(409);
    expect(mocks.tx.reservation.deleteMany).not.toHaveBeenCalled();
  });
});

describe("clients et réservations", () => {
  it("réserve les mutations aux administrateurs", async () => {
    mocks.guard.mockResolvedValue({ ok: false, response: NextResponse.json({}, { status: 403 }) });
    for (const remove of [removeVehicle, removeClient, removeRental, removeClaim, removeInfraction, removeTasrih]) {
      expect((await remove(request(true), params)).status).toBe(403);
    }
    expect(mocks.tx.vehicle.findUnique).not.toHaveBeenCalled();
    expect(mocks.tx.client.findUnique).not.toHaveBeenCalled();
    expect(mocks.tx.reservation.deleteMany).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });

  it("supprime un client avec ses anciennes réservations non protégées après confirmation", async () => {
    mocks.tx.client.findUnique.mockResolvedValue({ _count: { reservations: 1 } });
    mocks.tx.reservation.findFirst.mockResolvedValue(null);
    const first = await removeClient(request(), params);
    expect(first.status).toBe(409);
    expect((await first.json()).code).toBe("LINKED_RECORDS");
    expect(mocks.tx.reservation.deleteMany).not.toHaveBeenCalled();
    expect((await removeClient(request(true), params)).status).toBe(200);
    expect(mocks.tx.reservation.deleteMany).toHaveBeenCalledWith({ where: { clientId: "doc" } });
    expect(mocks.tx.client.delete).toHaveBeenCalledWith({ where: { id: "doc" } });
  });

  it("garde un client dont une réservation doit être conservée", async () => {
    mocks.tx.client.findUnique.mockResolvedValue({ _count: { reservations: 1 } });
    mocks.tx.reservation.findFirst.mockResolvedValue({ id: "r1" });
    expect((await removeClient(request(true), params)).status).toBe(409);
    expect(mocks.tx.client.delete).not.toHaveBeenCalled();
  });

  it("informe de la protection ou de la disparition d’une réservation", async () => {
    mocks.tx.reservation.deleteMany.mockResolvedValue({ count: 0 });
    mocks.tx.reservation.findUnique.mockResolvedValueOnce({ id: "doc" }).mockResolvedValueOnce(null);
    expect((await removeRental(request(), params)).status).toBe(409);
    expect((await removeRental(request(), params)).status).toBe(404);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});

describe("brouillons", () => {
  it("restreint la suppression d’un sinistre à son agence et préserve les pièces", async () => {
    mocks.tx.sinistre.deleteMany.mockResolvedValue({ count: 1 });
    expect((await removeClaim(request(), params)).status).toBe(200);
    expect(mocks.tx.sinistre.deleteMany).toHaveBeenCalledWith({ where: expect.objectContaining({
      id: "doc", agencyId: "test-agency", statut: "brouillon", documents: { none: {} },
    }) });
  });

  it("ne journalise pas une suppression d’infraction ou de déclaration refusée", async () => {
    mocks.tx.infraction.deleteMany.mockResolvedValue({ count: 0 });
    mocks.tx.infraction.findFirst.mockResolvedValue({ id: "doc" });
    mocks.tx.tasrihPreDeclaration.deleteMany.mockResolvedValue({ count: 0 });
    mocks.tx.tasrihPreDeclaration.findFirst.mockResolvedValue({ id: "doc" });
    expect((await removeInfraction(request(), params)).status).toBe(409);
    expect((await removeTasrih(request(), params)).status).toBe(409);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});
