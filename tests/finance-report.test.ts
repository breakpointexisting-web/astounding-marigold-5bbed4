import { describe, expect, it } from "vitest";
import { contributions, previousPeriod, type SummaryRow } from "../src/lib/finance/report";

describe("comparaison Finance", () => {
  it("compare deux mois entiers même si février est plus court", () => {
    expect(previousPeriod({ from:"2026-02-01", through:"2026-02-28" })).toEqual({
      from:"2026-01-01", through:"2026-01-31",
    });
  });
  it("borne un mois en cours au dernier jour du mois de référence", () => {
    expect(previousPeriod({ from:"2026-03-01", through:"2026-03-30" })).toEqual({
      from:"2026-02-01", through:"2026-02-28",
    });
  });
  it("compare une période personnalisée à la période contiguë de même longueur", () => {
    expect(previousPeriod({ from:"2026-03-28", through:"2026-04-02" })).toEqual({
      from:"2026-03-22", through:"2026-03-27",
    });
  });
  it("explique l’évolution d’un ratio avec le dénominateur de chaque agence et période", () => {
    const amounts = { revenueHT:100, revenueTTC:120, costHT:40, marginHT:60 };
    const make = (rentedDays:number, availableDays:number):SummaryRow => ({
      ...amounts, rentedDays, availableDays,
      vehicles:[{ ...amounts, brand:"Demo", model:"A", vehicleId:"a", plate:"XX", rentedDays, availableDays }],
    });
    expect(contributions(make(6,10),make(3,6)).utilization).toEqual([
      { vehicleId:"a", label:"Demo A · XX", delta:10 },
    ]);
  });
  it("ne transforme pas une marge incomplète en baisse", () => {
    const make = (costHT:number|null):SummaryRow => {
      const a = { revenueHT:100, revenueTTC:120, costHT, marginHT:costHT == null ? null : 100-costHT,
        rentedDays:2, availableDays:4 };
      return {...a, vehicles:[{...a, vehicleId:"a", brand:"Demo",model:"A",plate:"XX"}]};
    };
    expect(contributions(make(null),make(40)).marginHT).toEqual([]);
  });
});
