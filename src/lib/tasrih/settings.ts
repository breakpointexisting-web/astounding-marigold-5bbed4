import { db } from "@/lib/db";
import { TASRIH_DEFAULT_SETTINGS } from "@/lib/tasrih/pre-declaration";

export interface TasrihSettingsValues {
  portalUrl: string;
  contactEmail: string;
  attentionWindowHours: number;
  driverDeclarationMaxMb: number;
  /**
   * Phase 3 — durée de conservation des documents (jours). NULL = aucune
   * durée imposée (aucune durée légale n'est inventée par l'application).
   */
  documentRetentionDays: number | null;
  /** Phase 3 — taille maximale d'un fichier téléversé (Mo). */
  maxFileMb: number;
  /** Phase 3 — taille maximale du dossier PDF unique (Mo) — guide NARSA. */
  maxBundleMb: number;
  /** Note libre facultative, sans valeur légale par défaut. */
  preDeclarationDocNote: string | null;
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
      documentRetentionDays:
        // NULL tant que l'agence n'a rien configuré (aucune valeur légale
        // inventée) — la colonne peut aussi être absente (migration non
        // encore appliquée).
        typeof row.documentRetentionDays === "number" ? row.documentRetentionDays : null,
      maxFileMb:
        typeof row.maxFileMb === "number" ? row.maxFileMb : TASRIH_DEFAULT_SETTINGS.maxFileMb,
      maxBundleMb:
        typeof row.maxBundleMb === "number" ? row.maxBundleMb : TASRIH_DEFAULT_SETTINGS.maxBundleMb,
      preDeclarationDocNote:
        typeof row.preDeclarationDocNote === "string" && row.preDeclarationDocNote.trim()
          ? row.preDeclarationDocNote.trim()
          : null,
    };
  } catch {
    return { ...TASRIH_DEFAULT_SETTINGS };
  }
}
