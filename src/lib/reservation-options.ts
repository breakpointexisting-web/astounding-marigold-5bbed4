/**
 * Lecture du champ `Reservation.options`.
 *
 * Deux formats coexistent :
 *  - l'application de gestion y écrit du texte libre (« Siège bébé, GPS ») ;
 *  - le site public y écrit un JSON enrichi :
 *      { ids, options: [{ label, pricePerDayHT, days, totalHT }], optionsHT,
 *        pickupLocation, dropoffLocation, licenseNumber, nationality,
 *        source: "website", … }
 *
 * Cette fonction normalise les deux cas afin que l'interface n'affiche jamais
 * du JSON brut à l'utilisateur.
 */

export interface ParsedBookingOption {
  label: string;
  pricePerDayHT?: number;
  days?: number;
  totalHT?: number;
}

export interface ParsedBookingOptions {
  /** Vrai si le champ contenait bien du JSON structuré (réservation du site). */
  isStructured: boolean;
  /** Libellés lisibles (options tarifées ou texte libre saisi dans l'app). */
  labels: string[];
  options: ParsedBookingOption[];
  pickupLocation: string | null;
  dropoffLocation: string | null;
  optionsHT: number | null;
  /** Sous-total « location seule » déclaré par le site (nouveau format). */
  locationHT: number | null;
  /** Ancien nom éventuel du sous-total déclaré. */
  subtotalHT: number | null;
  source: string | null;
}

const EMPTY: ParsedBookingOptions = {
  isStructured: false,
  labels: [],
  options: [],
  pickupLocation: null,
  dropoffLocation: null,
  optionsHT: null,
  locationHT: null,
  subtotalHT: null,
  source: null,
};

export function parseBookingOptions(raw: string | null | undefined): ParsedBookingOptions {
  const text = (raw ?? "").trim();
  if (!text) return EMPTY;

  // Texte libre saisi manuellement dans l'application
  if (!text.startsWith("{")) {
    return { ...EMPTY, labels: [text] };
  }

  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") {
      return { ...EMPTY, labels: [text] };
    }

    const options: ParsedBookingOption[] = Array.isArray(parsed.options)
      ? parsed.options
          .filter((o: any) => o && typeof o === "object")
          .map((o: any) => ({
            label: String(o.label ?? o.id ?? "Option"),
            pricePerDayHT: Number(o.pricePerDayHT) || 0,
            days: Number(o.days) || undefined,
            totalHT: Number(o.totalHT) || 0,
          }))
      : [];

    const labels =
      options.length > 0
        ? options.map((o) => o.label)
        : Array.isArray(parsed.ids) && parsed.ids.length > 0
        ? parsed.ids.map(String)
        : [];

    const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : null);

    return {
      isStructured: true,
      labels,
      options,
      pickupLocation: parsed.pickupLocation ? String(parsed.pickupLocation) : null,
      dropoffLocation: parsed.dropoffLocation ? String(parsed.dropoffLocation) : null,
      optionsHT: num(parsed.optionsHT),
      locationHT: num(parsed.locationHT),
      subtotalHT: num(parsed.subtotalHT),
      source: parsed.source ? String(parsed.source) : null,
    };
  } catch {
    // JSON invalide : on retombe sur l'affichage du texte brut
    return { ...EMPTY, labels: [text] };
  }
}
