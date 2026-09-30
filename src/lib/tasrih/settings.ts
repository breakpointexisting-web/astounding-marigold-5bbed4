import { db } from "@/lib/db";
import { TASRIH_DEFAULT_SETTINGS } from "@/lib/tasrih/pre-declaration";

export interface TasrihSettingsValues {
  portalUrl: string;
  contactEmail: string;
  attentionWindowHours: number;
  driverDeclarationMaxMb: number;
}

/**
 * Paramètres configurables du module Tasrih. Tant que la table n'existe pas
 * (migration non appliquée), on retombe sur les valeurs par défaut : aucune
 * route ne casse.
 */
export async function getTasrihSettings(): Promise<TasrihSettingsValues> {
  try {
    const row = await (db as any).tasrihSettings.findUnique({ where: { id: "singleton" } });
    if (!row) return { ...TASRIH_DEFAULT_SETTINGS };
    return {
      portalUrl: row.portalUrl || TASRIH_DEFAULT_SETTINGS.portalUrl,
      contactEmail: row.contactEmail || TASRIH_DEFAULT_SETTINGS.contactEmail,
      attentionWindowHours:
        typeof row.attentionWindowHours === "number"
          ? row.attentionWindowHours
          : TASRIH_DEFAULT_SETTINGS.attentionWindowHours,
      driverDeclarationMaxMb:
        typeof row.driverDeclarationMaxMb === "number"
          ? row.driverDeclarationMaxMb
          : TASRIH_DEFAULT_SETTINGS.driverDeclarationMaxMb,
    };
  } catch {
    return { ...TASRIH_DEFAULT_SETTINGS };
  }
}
