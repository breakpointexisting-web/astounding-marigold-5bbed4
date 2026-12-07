import { describe, expect, it } from "vitest";
import { nativeValidationKey } from "@/lib/native-validation";
import { nativeValidationKey as publicValidationKey } from "../site-public/src/lib/native-validation";

const state = (property?: keyof ValidityState): ValidityState => ({
  badInput: false,
  customError: false,
  patternMismatch: false,
  rangeOverflow: false,
  rangeUnderflow: false,
  stepMismatch: false,
  tooLong: false,
  tooShort: false,
  typeMismatch: false,
  valid: !property,
  valueMissing: false,
  ...(property ? { [property]: true } : {}),
});

describe.each([nativeValidationKey, publicValidationKey])("contraintes natives localisées", key => {
  it("reconnaît les contraintes sans changer leurs règles", () => {
    expect(key(state("valueMissing"), "text")).toBe("required");
    expect(key(state("typeMismatch"), "email")).toBe("email");
    expect(key(state("typeMismatch"), "url")).toBe("url");
    expect(key(state("rangeUnderflow"), "number")).toBe("underflow");
    expect(key(state("rangeOverflow"), "number")).toBe("overflow");
    expect(key(state("patternMismatch"), "text")).toBe("pattern");
    expect(key(state(), "text")).toBeUndefined();
  });
});
