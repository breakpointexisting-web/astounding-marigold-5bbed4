// =============================================================================
// Abstraction « Tasrih Saeq » — canal de déclaration des infractions.
//
// Principe : le workflow est SEMI-MANUEL. L'agence prépare les données
// (plaque, véhicule, conducteur, CIN, permis, dates) puis l'utilisateur
// déclare MANUELLEMENT sur le portail officiel Tasrih Saeq (NARSA).
//
// - Il n'y a AUCUNE automatisation NARSA, AUCUN scraping, AUCUN contournement
//   de la sécurité du portail, et AUCUN secret stocké en clair ni en base.
// - `prepare()` ne fait QUE regrouper les données ; il ne « déclare »
//   jamais. La déclaration est toujours confirmée par l'utilisateur
//   (`markDeclared`) avec référence, date, notes et preuve.
// - Le provider est interchangeable (`ManualTasrihProvider` aujourd'hui,
//   `NarsaApiTasrihProvider` plus tard via env) SANS toucher au module,
//   à l'UI ni à la base : la persistance reste du côté du module
//   (routes API + table TasrihDeclaration).
// =============================================================================

export interface TasrihPrepareInput {
  infractionReference: string;
  offenseDate: Date;
  vehicle: {
    brand: string;
    model: string;
    year: number;
    plate: string;
  };
  driver: {
    fullName: string;
    cin?: string | null;
    licenseNumber?: string | null;
    licenseExpiryDate?: Date | null;
  };
}

export interface TasrihPreparedData {
  // JSON stockable dans TasrihDeclaration.preparedData — les données
  // à saisir sur le portail officiel par l'utilisateur.
  infractionReference: string;
  offenseDate: string; // ISO
  vehicle: string; // « Renault Clio (12345-A-6) »
  plate: string;
  driverFullName: string;
  driverCin: string;
  licenseNumber: string;
  licenseExpiryDate: string; // ISO ou ""
  preparedAt: string; // ISO
}

export interface TasrihMarkDeclaredInput {
  infractionReference: string;
  /** Référence portée par le portail Tasrih Saeq (facultatif mais conseillé). */
  reference?: string | null;
  /** Date effective de la déclaration sur le portail. */
  declaredAt: Date;
  notes?: string | null;
}

export interface TasrihResult {
  ok: boolean;
  error?: string;
}

export interface TasrihSaeqProvider {
  /** Identifiant du canal (« manual », « narsa-api », …). */
  readonly name: string;

  /**
   * Prépare (regroupe) les données de déclaration. Ne déclenche AUCUNE
   * déclaration : le résultat sert de base de saisie pour l'utilisateur.
   */
  prepare(input: TasrihPrepareInput): Promise<TasrihPreparedData>;

  /**
   * Prise en compte de la déclaration EFFECTUÉE par l'utilisateur sur le
   * portail officiel. Dans le provider manuel : simple validation de la
   * cohérence (rien à appeler à l'extérieur).
   */
  markDeclared(input: TasrihMarkDeclaredInput): Promise<TasrihResult>;
}

// ------------------------------ Provider manuel -----------------------------

/**
 * Canal manuel : aucun appel externe. La préparation regroupe les données,
 * la « déclaration » est l'action humaine sur le portail ; le provider
 * valide juste la cohérence du jeu de données.
 */
export class ManualTasrihProvider implements TasrihSaeqProvider {
  readonly name = "manual";

  async prepare(input: TasrihPrepareInput): Promise<TasrihPreparedData> {
    return {
      infractionReference: input.infractionReference,
      offenseDate: new Date(input.offenseDate).toISOString(),
      vehicle: `${input.vehicle.brand} ${input.vehicle.model} (${input.vehicle.plate})`,
      plate: input.vehicle.plate,
      driverFullName: input.driver.fullName,
      driverCin: input.driver.cin || "",
      licenseNumber: input.driver.licenseNumber || "",
      licenseExpiryDate: input.driver.licenseExpiryDate
        ? new Date(input.driver.licenseExpiryDate).toISOString()
        : "",
      preparedAt: new Date().toISOString(),
    };
  }

  async markDeclared(input: TasrihMarkDeclaredInput): Promise<TasrihResult> {
    // Canal manuel : rien à envoyer. On contrôle la cohérence minimale.
    if (!input.infractionReference) {
      return { ok: false, error: "Référence de l'infraction manquante." };
    }
    if (!input.declaredAt || Number.isNaN(new Date(input.declaredAt).getTime())) {
      return { ok: false, error: "Date de déclaration invalide." };
    }
    return { ok: true };
  }
}

// ------------------------------ Sélection du canal --------------------------

/**
 * Point d'échange du provider. Le provider futur « NARSA API » se
 branchera ici (env `TASRIH_PROVIDER=narsa-api`) avec :
 * - identifiants server-side (variables d'environnement, jamais en clair
 *   dans la base ni dans les logs),
 * - timeout / retry / journalisation des échanges,
 * - aucune donnée sensible persistée.
 */
export function getTasrihProvider(): TasrihSaeqProvider {
  const mode = process.env.TASRIH_PROVIDER || "manual";
  switch (mode) {
    case "manual":
    default:
      return new ManualTasrihProvider();
  }
}
