import { describe, expect, it } from "vitest";
import { dictionaries, localizeBookingError, pickupOptions } from "../site-public/src/lib/messages";

describe("localisation du site public", () => {
  it("conserve les lieux proposés alignés entre les deux langues", () => {
    expect(dictionaries.fr.booking.pickupLocations).toHaveLength(dictionaries.ar.booking.pickupLocations.length);
    expect(new Set(dictionaries.fr.booking.pickupLocations).size).toBe(dictionaries.fr.booking.pickupLocations.length);
    expect(new Set(dictionaries.ar.booking.pickupLocations).size).toBe(dictionaries.ar.booking.pickupLocations.length);
  });
  it("traduit le libellé sans modifier la valeur sélectionnée", () => {
    const original = dictionaries.ar.booking.pickupLocations[1];
    const option = pickupOptions("fr", original)[1];
    expect(option).toEqual({ label: dictionaries.fr.booking.pickupLocations[1], value: original });
    expect(pickupOptions("ar", option.value)[1].value).toBe(original);
    expect(pickupOptions("fr", "Lieu libre").some(item => item.value === "Lieu libre")).toBe(false);
  });
  it("traduit une erreur connue et conserve une erreur inconnue", () => {
    expect(localizeBookingError("Champs manquants ou invalides", "ar")).toBe("توجد حقول ناقصة أو غير صالحة");
    expect(localizeBookingError("Champs manquants ou invalides", "fr")).toBe("Champs manquants ou invalides");
    expect(localizeBookingError("Erreur inconnue avec détails", "ar")).toBe("Erreur inconnue avec détails");
    expect(localizeBookingError("__proto__", "ar")).toBe("__proto__");
  });
});
