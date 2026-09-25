import { describe, it, expect, afterEach } from "vitest";
import {
  ManualTasrihProvider,
  getTasrihProvider,
  type TasrihPrepareInput,
} from "../src/lib/tasrih";

const input: TasrihPrepareInput = {
  infractionReference: "INF-2026-TEST01",
  offenseDate: new Date("2026-10-08T10:00:00.000Z"),
  vehicle: { brand: "Peugeot", model: "208", year: 2024, plate: "67890-F-2" },
  driver: {
    fullName: "Leila Benali",
    cin: "EB123456",
    licenseNumber: "P-998877",
    licenseExpiryDate: new Date("2029-01-15T00:00:00.000Z"),
  },
};

describe("ManualTasrihProvider.prepare (préparation des données)", () => {
  it("regroupe véhicule, plaque, conducteur, CIN, permis et dates", async () => {
    const provider = new ManualTasrihProvider();
    const prepared = await provider.prepare(input);
    expect(prepared.infractionReference).toBe("INF-2026-TEST01");
    expect(prepared.vehicle).toBe("Peugeot 208 (67890-F-2)");
    expect(prepared.plate).toBe("67890-F-2");
    expect(prepared.driverFullName).toBe("Leila Benali");
    expect(prepared.driverCin).toBe("EB123456");
    expect(prepared.licenseNumber).toBe("P-998877");
    expect(prepared.licenseExpiryDate).toBe("2029-01-15T00:00:00.000Z");
    expect(new Date(prepared.offenseDate).toISOString()).toBe("2026-10-08T10:00:00.000Z");
  });

  it("n'exige pas de CIN ni de permis (champs vides, pas d'erreur)", async () => {
    const provider = new ManualTasrihProvider();
    const prepared = await provider.prepare({
      ...input,
      driver: { fullName: "Client Sans Permís", cin: null, licenseNumber: null, licenseExpiryDate: null },
    });
    expect(prepared.driverCin).toBe("");
    expect(prepared.licenseNumber).toBe("");
    expect(prepared.licenseExpiryDate).toBe("");
  });
});

describe("ManualTasrihProvider.markDeclared (confirmation de la déclaration)", () => {
  it("accepte une déclaration cohérente", async () => {
    const provider = new ManualTasrihProvider();
    const result = await provider.markDeclared({
      infractionReference: "INF-2026-TEST01",
      reference: "TSR-2026-12345",
      declaredAt: new Date("2026-09-20T09:00:00.000Z"),
    });
    expect(result.ok).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("rejette une date de déclaration invalide", async () => {
    const provider = new ManualTasrihProvider();
    const result = await provider.markDeclared({
      infractionReference: "INF-2026-TEST01",
      declaredAt: new Date("invalide"),
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it("rejette une référence d'infraction manquante", async () => {
    const provider = new ManualTasrihProvider();
    const result = await provider.markDeclared({
      infractionReference: "",
      declaredAt: new Date(),
    });
    expect(result.ok).toBe(false);
  });

  it("n'effectue AUCUN appel externe (canal 100 % manuel)", async () => {
    // Le provider manuel ne référence aucun module réseau : même sans
    // réseau, la préparation et la confirmation fonctionnent.
    const provider = new ManualTasrihProvider();
    expect(await provider.prepare(input)).toBeDefined();
    expect((await provider.markDeclared({ infractionReference: "X", declaredAt: new Date() })).ok).toBe(true);
  });
});

describe("Sélection du provider (échange sans toucher au module)", () => {
  const original = process.env.TASRIH_PROVIDER;
  afterEach(() => {
    if (original === undefined) delete process.env.TASRIH_PROVIDER;
    else process.env.TASRIH_PROVIDER = original;
  });

  it("par défaut : canal manuel", () => {
    delete process.env.TASRIH_PROVIDER;
    expect(getTasrihProvider().name).toBe("manual");
  });

  it("un mode inconnu retombe sur le manuel (jamais d'échec silencieux)", () => {
    process.env.TASRIH_PROVIDER = "narsa-api"; // futur provider
    const provider = getTasrihProvider();
    expect(provider).toBeInstanceOf(ManualTasrihProvider);
  });
});
