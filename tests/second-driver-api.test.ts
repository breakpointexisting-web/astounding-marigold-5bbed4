import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";

/* ============================================================
   POST /api/reservations — contrat « deuxième conducteur ».

   La base est remplacée par des doubles : ce test verrouille le
   comportement HTTP (validation AVANT toute écriture, erreurs indexées
   par champ) et la forme exacte des données envoyées à Prisma.
   ============================================================ */

const mocks = vi.hoisted(() => ({
  vehicleFindUnique: vi.fn(),
  vehicleUpdate: vi.fn(),
  reservationFindFirst: vi.fn(),
  reservationFindUnique: vi.fn(),
  reservationCreate: vi.fn(),
  reservationUpdate: vi.fn(),
  sinistreFindFirst: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    vehicle: { findUnique: mocks.vehicleFindUnique, update: mocks.vehicleUpdate },
    reservation: {
      findFirst: mocks.reservationFindFirst,
      findUnique: mocks.reservationFindUnique,
      create: mocks.reservationCreate,
      update: mocks.reservationUpdate,
    },
    sinistre: { findFirst: mocks.sinistreFindFirst },
  },
}));

vi.mock("@/lib/audit", () => ({ logAction: vi.fn() }));

import { POST } from "@/app/api/reservations/route";
import { PUT } from "@/app/api/reservations/[id]/route";

const VALID = {
  firstName: "Karim",
  lastName: "Tazi",
  idNumber: "AB123456",
  licenseNumber: "12-345-678",
  phone: "+212 661 000000",
};

function body(extra: Record<string, unknown> = {}) {
  return {
    vehicleId: "veh-1",
    clientId: "cli-1",
    startDate: "2026-11-01T09:00:00.000Z",
    endDate: "2026-11-04T09:00:00.000Z",
    ...extra,
  };
}

function request(payload: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/reservations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.vehicleFindUnique.mockResolvedValue({
    id: "veh-1",
    brand: "Dacia",
    model: "Logan",
    plate: "12345-A-6",
    category: {
      id: "cat-1",
      name: "Économique",
      basePriceDay: 300,
      price3to6Days: null,
      price7plusDays: null,
    },
  });
  mocks.reservationFindFirst.mockResolvedValue(null);
  mocks.sinistreFindFirst.mockResolvedValue(null);
  mocks.reservationCreate.mockImplementation(async ({ data }: any) => ({
    id: "res-1",
    reference: "RES-2026-ABC123",
    ...data,
    vehicle: { brand: "Dacia", model: "Logan", plate: "12345-A-6" },
    client: { id: "cli-1", firstName: "Karim", lastName: "Tazi" },
  }));
  const existing = {
    id: "res-1",
    reference: "RES-2026-ABC123",
    vehicleId: "veh-1",
    clientId: "cli-1",
    status: "confirmed",
    paymentStatus: "unpaid",
    paidAmount: 0,
    totalTTC: 900,
    updatedAt: new Date("2026-10-01T12:00:00Z"),
    startDate: new Date("2026-11-01T09:00:00.000Z"),
    endDate: new Date("2026-11-04T09:00:00.000Z"),
    secondDriver: null,
  };
  mocks.reservationFindUnique.mockResolvedValue(existing);
  mocks.reservationUpdate.mockImplementation(async ({ data }: any) => ({
    ...existing,
    ...data,
  }));
});

describe("réservation sans secondDriver — ancien site", () => {
  it("enregistre le prix TTC calculé quand le paiement intégral est confirmé à la création", async () => {
    const res = await POST(request(body({ paymentStatus: "paid" })));
    expect(res.status).toBe(201);
    expect(mocks.reservationCreate.mock.calls[0][0].data).toMatchObject({ paymentStatus: "paid", totalTTC: 900, paidAmount: 900 });
  });

  it("conserve un montant explicite et ne suppose pas de paiement pour un dossier impayé", async () => {
    await POST(request(body({ paymentStatus: "partial", paidAmount: 300 })));
    expect(mocks.reservationCreate.mock.calls[0][0].data).toMatchObject({ paymentStatus: "partial", paidAmount: 300 });
    await POST(request(body()));
    expect(mocks.reservationCreate.mock.calls[1][0].data).toMatchObject({ paymentStatus: "unpaid", paidAmount: 0 });
  });

  it("refuse un montant partiel manquant ou égal au total", async () => {
    expect((await POST(request(body({ paymentStatus: "partial" })))).status).toBe(400);
    expect((await POST(request(body({ paymentStatus: "partial", paidAmount: 900 })))).status).toBe(400);
    expect((await POST(request(body({ paymentStatus: "partial", paidAmount: "1e2" })))).status).toBe(400);
    expect((await POST(request(body({ paymentStatus: "partial", paidAmount: "300.5" })))).status).toBe(400);
    expect(mocks.reservationCreate).not.toHaveBeenCalled();
  });
  it("rejects a reservation if another booking appeared after the availability search", async () => {
    mocks.reservationFindFirst.mockResolvedValueOnce({ id: "conflicting-booking" });
    const res = await POST(request(body()));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: "Véhicule non disponible sur cette période" });
    expect(mocks.reservationCreate).not.toHaveBeenCalled();
  });

  it("rejects a reservation if an immobilisation appeared after the availability search", async () => {
    mocks.sinistreFindFirst.mockResolvedValueOnce({ id: "incident", reference: "SIN-1" });
    const res = await POST(request(body()));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "VEHICLE_IMMOBILIZED" });
    expect(mocks.reservationCreate).not.toHaveBeenCalled();
  });
  it("crée la réservation comme avant (aucune clé secondDriver)", async () => {
    const res = await POST(request(body()));
    expect(res.status).toBe(201);

    expect(mocks.reservationCreate).toHaveBeenCalledTimes(1);
    const data = mocks.reservationCreate.mock.calls[0][0].data;
    expect(data).not.toHaveProperty("secondDriver");
    // Le prix n'est jamais touché par l'option. 3 j × 300 TTC = 900 (pas de TVA ajoutée).
    expect(data.totalTTC).toBe(900);
    expect(data.tvaAmount).toBe(0);
  });

  it("accepte secondDriver: null (champ explicitement vide)", async () => {
    const res = await POST(request(body({ secondDriver: null })));
    expect(res.status).toBe(201);
    expect(mocks.reservationCreate.mock.calls[0][0].data).not.toHaveProperty(
      "secondDriver"
    );
  });
});

describe("réservation avec secondDriver valide", () => {
  it("stocke les cinq champs normalisés et ne change pas le prix", async () => {
    const res = await POST(request(body({ secondDriver: VALID })));
    expect(res.status).toBe(201);

    const data = mocks.reservationCreate.mock.calls[0][0].data;
    expect(data.secondDriver).toEqual(VALID);
    expect(data.totalTTC).toBe(900);
    expect(data.subtotalHT).toBe(900);
    expect(data.tvaAmount).toBe(0);
  });

  it("stocke null pour un téléphone facultatif vide", async () => {
    const res = await POST(
      request(body({ secondDriver: { ...VALID, phone: "  " } }))
    );
    expect(res.status).toBe(201);
    expect(mocks.reservationCreate.mock.calls[0][0].data.secondDriver).toEqual({
      firstName: "Karim",
      lastName: "Tazi",
      idNumber: "AB123456",
      licenseNumber: "12-345-678",
      phone: null,
    });
  });
});

describe("réservation avec secondDriver incomplet", () => {
  it("renvoie 400 avec les erreurs indexées par champ, avant toute lecture", async () => {
    const res = await POST(request(body({ secondDriver: { firstName: " " } })));
    expect(res.status).toBe(400);

    const payload = await res.json();
    expect(payload.error).toBe("Deuxième conducteur : champs manquants ou invalides.");
    expect(Object.keys(payload.errors).sort()).toEqual([
      "secondDriver.firstName",
      "secondDriver.idNumber",
      "secondDriver.lastName",
      "secondDriver.licenseNumber",
    ]);
    expect(mocks.vehicleFindUnique).not.toHaveBeenCalled();
    expect(mocks.reservationCreate).not.toHaveBeenCalled();
  });

  it("renvoie une erreur ciblée pour un téléphone invalide", async () => {
    const res = await POST(
      request(body({ secondDriver: { ...VALID, phone: "12" } }))
    );
    expect(res.status).toBe(400);

    const payload = await res.json();
    expect(Object.keys(payload.errors)).toEqual(["secondDriver.phone"]);
    expect(mocks.reservationCreate).not.toHaveBeenCalled();
  });
});

describe("PUT /api/reservations/[id] — option facultative", () => {
  const params = { params: Promise.resolve({ id: "res-1" }) };

  it("n'écrit pas secondDriver quand le champ est absent (ancien formulaire)", async () => {
    const res = await PUT(request({ paymentStatus: "paid" }), params);
    expect(res.status).toBe(200);
    expect(mocks.reservationUpdate.mock.calls[0][0].data).not.toHaveProperty(
      "secondDriver"
    );
  });

  it("enregistre le solde complet lors de la confirmation d’un dossier partiellement payé", async () => {
    mocks.reservationFindUnique.mockResolvedValueOnce({ id: "res-1", paymentStatus: "partial", paidAmount: 300, totalTTC: 900 });
    const res = await PUT(request({ paymentStatus: "paid" }), params);
    expect(res.status).toBe(200);
    expect(mocks.reservationUpdate.mock.calls[0][0].data).toMatchObject({ paymentStatus: "paid", paidAmount: 900 });
    expect(mocks.reservationUpdate.mock.calls[0][0].where).toEqual({ id: "res-1", paymentStatus: "partial", paidAmount: 300, totalTTC: 900 });
  });

  it("ne réduit pas un montant déjà encaissé supérieur au prix", async () => {
    mocks.reservationFindUnique.mockResolvedValueOnce({ id: "res-1", paymentStatus: "partial", paidAmount: 950, totalTTC: 900 });
    const res = await PUT(request({ paymentStatus: "paid" }), params);
    expect(res.status).toBe(200);
    expect(mocks.reservationUpdate.mock.calls[0][0].data.paidAmount).toBe(950);
  });

  it("refuse une confirmation si le montant a changé en parallèle", async () => {
    mocks.reservationUpdate.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("concurrent update", { code: "P2025", clientVersion: "test" }));
    const res = await PUT(request({ paymentStatus: "paid" }), params);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("Actualisez la fiche");
    expect(mocks.vehicleUpdate).not.toHaveBeenCalled();
  });

  it("ne crée pas de paiement lors d’une modification d’une fiche déjà marquée payée", async () => {
    mocks.reservationFindUnique.mockResolvedValueOnce({ id: "res-1", paymentStatus: "paid", paidAmount: 0, totalTTC: 900 });
    await PUT(request({ paymentStatus: "paid" }), params);
    expect(mocks.reservationUpdate.mock.calls[0][0].data).not.toHaveProperty("paidAmount");
  });

  it("permet une confirmation explicite d’une ancienne fiche marquée payée sans montant encaissé", async () => {
    mocks.reservationFindUnique.mockResolvedValueOnce({ id: "res-1", paymentStatus: "paid", paidAmount: 0, totalTTC: 900 });
    const res = await PUT(request({ paymentStatus: "paid", confirmPayment: true }), params);
    expect(res.status).toBe(200);
    expect(mocks.reservationUpdate.mock.calls[0][0].data).toMatchObject({ paymentStatus: "paid", paidAmount: 900 });
    expect(mocks.reservationUpdate.mock.calls[0][0].where).toEqual({ id: "res-1", paymentStatus: "paid", paidAmount: 0, totalTTC: 900 });
  });

  it("refuse une déclaration partielle incohérente", async () => {
    const res = await PUT(request({ paymentStatus: "partial", paidAmount: 1000 }), params);
    expect(res.status).toBe(400);
    expect((await PUT(request({ paymentStatus: "partial", paidAmount: "1e2" }), params)).status).toBe(400);
    expect(mocks.reservationUpdate).not.toHaveBeenCalled();
  });

  it("refuse une fiche périmée avant de modifier un paiement", async () => {
    const res = await PUT(request({ paymentStatus: "partial", paidAmount: 300, expectedUpdatedAt: "2026-09-01T12:00:00Z" }), params);
    expect(res.status).toBe(409);
    expect(mocks.reservationUpdate).not.toHaveBeenCalled();
  });

  it("protège aussi un montant partiel contre une modification simultanée", async () => {
    const res = await PUT(request({ paymentStatus: "partial", paidAmount: 300, expectedUpdatedAt: "2026-10-01T12:00:00Z" }), params);
    expect(res.status).toBe(200);
    expect(mocks.reservationUpdate.mock.calls[0][0].where).toEqual({ id: "res-1", paymentStatus: "unpaid", paidAmount: 0, totalTTC: 900, updatedAt: new Date("2026-10-01T12:00:00Z") });
  });

  it("conserve le montant explicitement fourni lors d’une modification", async () => {
    await PUT(request({ paymentStatus: "partial", paidAmount: 300 }), params);
    expect(mocks.reservationUpdate.mock.calls[0][0].data).toMatchObject({ paymentStatus: "partial", paidAmount: 300 });
  });

  it("valide et remplace le deuxième conducteur", async () => {
    const res = await PUT(request({ secondDriver: VALID }), params);
    expect(res.status).toBe(200);
    expect(mocks.reservationUpdate.mock.calls[0][0].data.secondDriver).toEqual(VALID);
  });

  it("retire le deuxième conducteur avec null (DB NULL)", async () => {
    const res = await PUT(request({ secondDriver: null }), params);
    expect(res.status).toBe(200);
    expect(mocks.reservationUpdate.mock.calls[0][0].data.secondDriver).toBe(
      Prisma.DbNull
    );
  });

  it("refuse un deuxième conducteur incomplet sans rien écrire", async () => {
    const res = await PUT(request({ secondDriver: { firstName: "Karim" } }), params);
    expect(res.status).toBe(400);
    const payload = await res.json();
    expect(Object.keys(payload.errors).sort()).toEqual([
      "secondDriver.idNumber",
      "secondDriver.lastName",
      "secondDriver.licenseNumber",
    ]);
    expect(mocks.reservationUpdate).not.toHaveBeenCalled();
  });
});
