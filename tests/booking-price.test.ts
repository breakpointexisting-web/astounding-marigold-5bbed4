import { describe, expect, it } from "vitest";
import {
  computeBookingPrice,
  dailyRateForDuration,
  effectiveVehicleRates,
  reservationPriceFields,
  suggestedDeposit,
} from "@/lib/booking-price";
import {
  computeBookingPrice as siteComputeBookingPrice,
  dailyRateForDuration as siteDailyRateForDuration,
  reservationPriceFields as siteReservationPriceFields,
} from "../site-public/src/lib/booking-price";
import { formatMAD as siteFormatMAD } from "../site-public/src/lib/format";

/** Palier Peugeot 208 (exemple du bug) : 1–2 j 300, 3–6 j 290, 7 j+ 280. */
const PEUGEOT_208 = {
  basePriceDay: 300,
  price3to6Days: 290,
  price7plusDays: 280,
};

function quote(days: number) {
  const dailyRate = dailyRateForDuration(PEUGEOT_208, days);
  return computeBookingPrice(dailyRate, days);
}

describe("computeBookingPrice — tarifs TTC, aucune TVA ajoutée", () => {
  it("1 jour à 300 = 300", () => {
    expect(quote(1)).toEqual({ dailyRate: 300, days: 1, total: 300 });
  });

  it("2 jours à 300 = 600", () => {
    expect(quote(2)).toEqual({ dailyRate: 300, days: 2, total: 600 });
  });

  it("4 jours à 290 = 1 160", () => {
    expect(quote(4)).toEqual({ dailyRate: 290, days: 4, total: 1160 });
  });

  it("7 jours à 280 = 1 960", () => {
    expect(quote(7)).toEqual({ dailyRate: 280, days: 7, total: 1960 });
  });

  it("8 jours à 280 = 2 240", () => {
    expect(quote(8)).toEqual({ dailyRate: 280, days: 8, total: 2240 });
  });

  it("n'ajoute jamais 20 % (le bug 2 j × 300 → 720)", () => {
    expect(quote(2).total).not.toBe(720);
    expect(quote(2).total).toBe(600);
  });

  it("ignore un montant client : seul dailyRate × days compte", () => {
    const clientTotal = 99999;
    const { total } = computeBookingPrice(300, 2);
    expect(total).toBe(600);
    expect(total).not.toBe(clientTotal);
  });
});

describe("paliers — le tarif du palier s'applique à tous les jours", () => {
  it("1–2 j : tarif de base", () => {
    expect(dailyRateForDuration(PEUGEOT_208, 1)).toBe(300);
    expect(dailyRateForDuration(PEUGEOT_208, 2)).toBe(300);
  });

  it("3–6 j : palier intermédiaire", () => {
    expect(dailyRateForDuration(PEUGEOT_208, 3)).toBe(290);
    expect(dailyRateForDuration(PEUGEOT_208, 6)).toBe(290);
  });

  it("7 j et + : palier long", () => {
    expect(dailyRateForDuration(PEUGEOT_208, 7)).toBe(280);
    expect(dailyRateForDuration(PEUGEOT_208, 30)).toBe(280);
  });
});

describe("réservation persistée — TVA non ajoutée", () => {
  it("stocke totalTTC = tarif × jours, tvaAmount = 0, tvaRate = 0", () => {
    const stored = reservationPriceFields(300, 2);
    expect(stored.totalTTC).toBe(600);
    expect(stored.subtotalHT).toBe(600);
    expect(stored.dailyPriceHT).toBe(300);
    expect(stored.tvaAmount).toBe(0);
    expect(stored.tvaRate).toBe(0);
  });

  it("ajoute les options TTC sans TVA par-dessus", () => {
    const stored = reservationPriceFields(300, 2, 80);
    expect(stored.rentalTotal).toBe(600);
    expect(stored.optionsTotal).toBe(80);
    expect(stored.totalTTC).toBe(680);
    expect(stored.tvaAmount).toBe(0);
  });
});

describe("caution — 2 jours au tarif du palier (inchangée)", () => {
  it("2 × tarif journalier", () => {
    expect(suggestedDeposit(300)).toBe(600);
    expect(suggestedDeposit(280)).toBe(560);
  });
});

describe("tarif véhicule prioritaire sur la catégorie", () => {
  it("utilise priceDay du véhicule s'il est saisi", () => {
    const rates = effectiveVehicleRates({
      priceDay: 300,
      price3to6Days: 290,
      price7plusDays: 280,
      category: {
        basePriceDay: 400,
        price3to6Days: 380,
        price7plusDays: 350,
      },
    });
    expect(dailyRateForDuration(rates, 2)).toBe(300);
    expect(computeBookingPrice(dailyRateForDuration(rates, 2), 2).total).toBe(600);
  });
});

describe("formatMAD — Intl.NumberFormat (ex. 2 240 MAD)", () => {
  it("affiche 2 240 MAD pour 2240", () => {
    const formatted = siteFormatMAD(2240).replace(/\u00A0/g, " ");
    expect(formatted).toBe("2 240 MAD");
  });

  it("affiche 600 MAD pour 600", () => {
    const formatted = siteFormatMAD(600).replace(/\u00A0/g, " ");
    expect(formatted).toBe("600 MAD");
  });
});

describe("même fonction côté site public", () => {
  it("reproduit les 5 totaux", () => {
    const cases = [
      [1, 300],
      [2, 600],
      [4, 1160],
      [7, 1960],
      [8, 2240],
    ] as const;
    for (const [days, expected] of cases) {
      const dailyRate = siteDailyRateForDuration(PEUGEOT_208, days);
      expect(siteComputeBookingPrice(dailyRate, days).total).toBe(expected);
    }
  });

  it("persiste sans TVA ajoutée", () => {
    const stored = siteReservationPriceFields(300, 2);
    expect(stored.totalTTC).toBe(600);
    expect(stored.tvaAmount).toBe(0);
  });
});
