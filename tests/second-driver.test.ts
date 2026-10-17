import { describe, expect, it } from "vitest";
import {
  SECOND_DRIVER_PHONE_MAX_LENGTH,
  displaySecondDriverName,
  formatSecondDriverLine,
  isValidSecondDriverPhone,
  parseSecondDriverInput,
  parseStoredSecondDriver,
} from "@/lib/second-driver";

/* ============================================================
   OPTION « DEUXIÈME CONDUCTEUR » — contrat du site public.

   Champ optionnel `secondDriver` de la requête de réservation :
     { firstName, lastName, idNumber, licenseNumber, phone }
   ou null / absent. Un seul maximum, gratuit (aucun prix modifié).

   Ces tests fixent :
   - la rétrocompatibilité (absent / null = comme avant) ;
   - les quatre champs obligatoires non vides après trim ;
   - le téléphone facultatif, même règle que le conducteur principal ;
   - les erreurs indexées par champ (`secondDriver.firstName`, …) ;
   - la relecture d'une ancienne réservation (`secondDriver` NULL) ;
   - la ligne affichée dans les emails / WhatsApp / notifications.
   ============================================================ */

const VALID = {
  firstName: "Karim",
  lastName: "Tazi",
  idNumber: "AB123456",
  licenseNumber: "12-345-678",
  phone: "+212 661 000000",
};

describe("réservation sans deuxième conducteur (ancien site)", () => {
  it("accepte un champ absent", () => {
    const r = parseSecondDriverInput(undefined);
    expect(r.driver).toBeNull();
    expect(r.errors).toEqual({});
  });

  it("accepte un champ null", () => {
    const r = parseSecondDriverInput(null);
    expect(r.driver).toBeNull();
    expect(r.errors).toEqual({});
  });

  it("accepte une chaîne vide (champ vidé par un formulaire)", () => {
    const r = parseSecondDriverInput("   ");
    expect(r.driver).toBeNull();
    expect(r.errors).toEqual({});
  });
});

describe("deuxième conducteur valide", () => {
  it("normalise les cinq champs, trim compris", () => {
    const r = parseSecondDriverInput({
      firstName: "  Karim ",
      lastName: " Tazi  ",
      idNumber: " AB123456 ",
      licenseNumber: " 12-345-678 ",
      phone: " +212 661 000000 ",
    });
    expect(r.errors).toEqual({});
    expect(r.driver).toEqual({
      firstName: "Karim",
      lastName: "Tazi",
      idNumber: "AB123456",
      licenseNumber: "12-345-678",
      phone: "+212 661 000000",
    });
  });

  it("accepte un téléphone absent et le stocke à null", () => {
    const r = parseSecondDriverInput({ ...VALID, phone: "" });
    expect(r.errors).toEqual({});
    expect(r.driver?.phone).toBeNull();
  });

  it("accepte un champ phone totalement absent", () => {
    const { phone: _phone, ...withoutPhone } = VALID;
    const r = parseSecondDriverInput(withoutPhone);
    expect(r.errors).toEqual({});
    expect(r.driver?.phone).toBeNull();
  });

  it("ignore tout champ hors contrat (aucun impact tarifaire)", () => {
    const r = parseSecondDriverInput({
      ...VALID,
      pricePerDayHT: 500,
      totalHT: 2500,
      price: -1,
    });
    expect(r.errors).toEqual({});
    expect(Object.keys(r.driver ?? {}).sort()).toEqual([
      "firstName",
      "idNumber",
      "lastName",
      "licenseNumber",
      "phone",
    ]);
  });

  it("accepte le champ sérialisé en chaîne JSON", () => {
    const r = parseSecondDriverInput(JSON.stringify(VALID));
    expect(r.errors).toEqual({});
    expect(r.driver?.firstName).toBe("Karim");
  });
});

describe("deuxième conducteur incomplet — erreurs par champ", () => {
  it("exige les quatre champs obligatoires, jamais le téléphone", () => {
    const r = parseSecondDriverInput({});
    expect(r.driver).toBeNull();
    expect(r.errors).toEqual({
      "secondDriver.firstName": "Le prénom du deuxième conducteur est obligatoire.",
      "secondDriver.lastName": "Le nom du deuxième conducteur est obligatoire.",
      "secondDriver.idNumber":
        "Le numéro de CIN ou de passeport du deuxième conducteur est obligatoire.",
      "secondDriver.licenseNumber":
        "Le numéro de permis du deuxième conducteur est obligatoire.",
    });
    expect(Object.keys(r.errors).sort()).toEqual([
      "secondDriver.firstName",
      "secondDriver.idNumber",
      "secondDriver.lastName",
      "secondDriver.licenseNumber",
    ]);
  });

  it("considère les espaces seuls comme vides", () => {
    const r = parseSecondDriverInput({
      firstName: "   ",
      lastName: "\t",
      idNumber: "\n",
      licenseNumber: " ",
    });
    expect(r.errors["secondDriver.firstName"]).toBeDefined();
    expect(r.errors["secondDriver.lastName"]).toBeDefined();
    expect(r.errors["secondDriver.idNumber"]).toBeDefined();
    expect(r.errors["secondDriver.licenseNumber"]).toBeDefined();
  });

  it("ne renvoie que les champs réellement manquants", () => {
    const r = parseSecondDriverInput({ ...VALID, firstName: "", licenseNumber: "" });
    expect(Object.keys(r.errors).sort()).toEqual([
      "secondDriver.firstName",
      "secondDriver.licenseNumber",
    ]);
  });

  it("refuse un téléphone trop court", () => {
    const r = parseSecondDriverInput({ ...VALID, phone: "1234" });
    expect(r.errors["secondDriver.phone"]).toBeDefined();
    expect(Object.keys(r.errors)).toEqual(["secondDriver.phone"]);
  });

  it("refuse un téléphone contenant des lettres", () => {
    const r = parseSecondDriverInput({ ...VALID, phone: "appelez-moi" });
    expect(r.errors["secondDriver.phone"]).toBeDefined();
  });

  it("refuse un téléphone plus long que la règle du conducteur principal", () => {
    const r = parseSecondDriverInput({
      ...VALID,
      phone: "0".repeat(SECOND_DRIVER_PHONE_MAX_LENGTH + 1),
    });
    expect(r.errors["secondDriver.phone"]).toBeDefined();
  });

  it("refuse une valeur qui n'est ni objet ni null", () => {
    for (const invalid of [42, true, [], "pas du json"]) {
      const r = parseSecondDriverInput(invalid);
      expect(r.driver).toBeNull();
      expect(r.errors.secondDriver).toBeDefined();
    }
  });
});

describe("règle téléphone — même seuil que le conducteur principal", () => {
  it("accepte les formats marocains et internationaux plausibles", () => {
    expect(isValidSecondDriverPhone("+212 661 000000")).toBe(true);
    expect(isValidSecondDriverPhone("0661-00-00-00")).toBe(true);
    expect(isValidSecondDriverPhone("00212661000000")).toBe(true);
    expect(isValidSecondDriverPhone("+33 6 12 34 56 78")).toBe(true);
  });

  it("refuse les valeurs vides ou trop courtes", () => {
    expect(isValidSecondDriverPhone("")).toBe(false);
    expect(isValidSecondDriverPhone("0612345")).toBe(false);
  });
});

describe("ancienne réservation affichée dans le back-office", () => {
  it("retourne null pour une colonne absente (réservations antérieures)", () => {
    expect(parseStoredSecondDriver(undefined)).toBeNull();
    expect(parseStoredSecondDriver(null)).toBeNull();
    expect(parseStoredSecondDriver({})).toBeNull();
    expect(parseStoredSecondDriver("")).toBeNull();
    expect(parseStoredSecondDriver("   ")).toBeNull();
  });

  it("relit un objet JSONB valide", () => {
    expect(parseStoredSecondDriver(VALID)).toEqual(VALID);
  });

  it("relit une chaîne JSON (écriture historique du site)", () => {
    expect(parseStoredSecondDriver(JSON.stringify(VALID))).toEqual(VALID);
  });

  it("tolère un objet partiel au lieu de casser l'écran", () => {
    const driver = parseStoredSecondDriver({ firstName: "Karim", lastName: "Tazi" });
    expect(driver).not.toBeNull();
    expect(driver?.idNumber).toBe("");
    expect(driver?.phone).toBeNull();
  });

  it("ignore une valeur corrompue", () => {
    expect(parseStoredSecondDriver({ foo: "bar" })).toBeNull();
    expect(parseStoredSecondDriver("[1,2]")).toBeNull();
    expect(parseStoredSecondDriver("{pas du json")).toBeNull();
  });
});

describe("affichage — emails, WhatsApp, notifications, contrat PDF", () => {
  const driver = parseSecondDriverInput(VALID).driver!;

  it("forme le nom complet", () => {
    expect(displaySecondDriverName(driver)).toBe("Karim Tazi");
  });

  it("produit la ligne exacte demandée en français", () => {
    expect(formatSecondDriverLine(driver, "fr")).toBe(
      "Deuxième conducteur : Karim Tazi (CIN/Passeport : AB123456, Permis : 12-345-678)"
    );
  });

  it("produit les variantes arabe et anglaise", () => {
    expect(formatSecondDriverLine(driver, "ar")).toContain("السائق الثاني");
    expect(formatSecondDriverLine(driver, "ar")).toContain("AB123456");
    expect(formatSecondDriverLine(driver, "en")).toBe(
      "Second driver: Karim Tazi (ID/Passport: AB123456, Licence: 12-345-678)"
    );
  });

  it("ne produit aucune ligne quand il n'y a pas de deuxième conducteur", () => {
    expect(formatSecondDriverLine(null)).toBeNull();
    expect(formatSecondDriverLine(undefined)).toBeNull();
    expect(formatSecondDriverLine(parseStoredSecondDriver(null))).toBeNull();
  });

  it("reprend la valeur par défaut « — » pour un dossier partiel", () => {
    expect(
      formatSecondDriverLine(
        { firstName: "Karim", lastName: "Tazi", idNumber: "", licenseNumber: "", phone: null },
        "fr"
      )
    ).toBe("Deuxième conducteur : Karim Tazi (CIN/Passeport : —, Permis : —)");
  });
});
