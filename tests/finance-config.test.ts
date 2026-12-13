import { describe, expect, it } from "vitest";
import { configInput } from "@/lib/finance/config";

const cost = {
  action:"cost",agencyId:"a",vehicleId:"v",label:"Loyer",category:"lease_payment",
  amountHT:"1234.56",source:"contract",status:"justified",frequency:"monthly",
  startsOn:"2026-01-01",endsBefore:"2027-01-01",evidenceRef:null,expenseId:null,confirmedDistinct:true,
};

describe("saisie des coûts Finance",()=>{
  it("accepte un crédit-bail récurrent sans pièce jointe",()=>{
    expect(configInput.safeParse(cost).success).toBe(true);
  });
  it("refuse les coûts de maintenance, le risque de doublon et les dates invalides",()=>{
    expect(configInput.safeParse({...cost,category:"maintenance"}).success).toBe(false);
    expect(configInput.safeParse({...cost,confirmedDistinct:false}).success).toBe(false);
    expect(configInput.safeParse({...cost,startsOn:"2026-02-30"}).success).toBe(false);
  });
  it("exige le statut estimé pour une estimation et valide la périodicité",()=>{
    expect(configInput.safeParse({...cost,source:"estimate"}).success).toBe(false);
    expect(configInput.safeParse({...cost,source:"estimate",status:"estimated"}).success).toBe(true);
    expect(configInput.safeParse({...cost,frequency:"annual"}).success).toBe(false);
  });
  it("refuse des seuils de marge ou d'occupation inversés",()=>{
    const base={action:"thresholds",agencyId:"a",lossBelowHT:"10",profitableFromHT:"-10",
      underutilizationPct:null,troughPct:"80",peakPct:"20"};
    expect(configInput.safeParse(base).success).toBe(false);
    expect(configInput.safeParse({...base,lossBelowHT:null,profitableFromHT:null,troughPct:null,peakPct:null}).success).toBe(true);
  });
});
