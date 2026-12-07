/** Libellés des contraintes natives, sans changer les règles de validation. */
export type NativeValidationKey = "required" | "email" | "url" | "type" | "pattern" | "underflow" | "overflow" | "short" | "long" | "step" | "bad";
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export function nativeValidationKey(validity: ValidityState, type: string): NativeValidationKey | undefined {
  if (validity.valueMissing) return "required";
  if (validity.typeMismatch) return type === "email" ? "email" : type === "url" ? "url" : "type";
  if (validity.patternMismatch) return "pattern";
  if (validity.rangeUnderflow) return "underflow";
  if (validity.rangeOverflow) return "overflow";
  if (validity.tooShort) return "short";
  if (validity.tooLong) return "long";
  if (validity.stepMismatch) return "step";
  if (validity.badInput) return "bad";
  return undefined;
}

function isField(value: EventTarget | null): value is Field {
  return value instanceof HTMLInputElement || value instanceof HTMLTextAreaElement || value instanceof HTMLSelectElement;
}

/** Ne remplace jamais une erreur personnalisée ajoutée par un formulaire. */
export function installNativeValidation(doc: Document, message: (key: NativeValidationKey) => string): () => void {
  const owned = new WeakMap<Field, string>();
  const fields = new Set<Field>();
  const clear = (field: Field) => {
    if (owned.get(field) && field.validationMessage === owned.get(field)) field.setCustomValidity("");
    owned.delete(field);
    fields.delete(field);
  };
  const invalid = (event: Event) => {
    if (!isField(event.target)) return;
    const field = event.target;
    clear(field);
    if (field.validity.customError) return;
    const key = nativeValidationKey(field.validity, field instanceof HTMLInputElement ? field.type : "");
    if (!key) return;
    const text = message(key);
    field.setCustomValidity(text);
    owned.set(field, text);
    fields.add(field);
  };
  const input = (event: Event) => { if (isField(event.target)) clear(event.target); };
  doc.addEventListener("invalid", invalid, true);
  doc.addEventListener("input", input, true);
  doc.addEventListener("change", input, true);
  return () => {
    doc.removeEventListener("invalid", invalid, true);
    doc.removeEventListener("input", input, true);
    doc.removeEventListener("change", input, true);
    fields.forEach(clear);
  };
}
