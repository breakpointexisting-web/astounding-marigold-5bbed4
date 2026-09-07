import { db } from "@/lib/db";

export interface AgencySettings {
  name: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  ice: string;
  ifNumber: string;
  patente: string;
  rc: string;
  logoUrl: string | null;
  tvaRate: number;
}

// Récupère les paramètres de l'agence depuis la DB (singleton)
// À utiliser dans toutes les routes PDF pour des valeurs dynamiques
export async function getAgencySettings(): Promise<AgencySettings> {
  let settings = await db.agencySettings.findUnique({ where: { id: "singleton" } });
  if (!settings) {
    settings = await db.agencySettings.create({ data: { id: "singleton" } });
  }
  return {
    name: settings.name,
    address: settings.address,
    city: settings.city,
    phone: settings.phone,
    email: settings.email,
    ice: settings.ice,
    ifNumber: settings.ifNumber,
    patente: settings.patente,
    rc: settings.rc,
    logoUrl: settings.logoUrl,
    tvaRate: settings.tvaRate,
  };
}
