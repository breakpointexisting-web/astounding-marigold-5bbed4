"use client";

/**
 * Bloc « Tasrih-Saeq » du formulaire véhicule (fiche véhicule).
 *
 * Règles du guide NARSA (phase 2) :
 *  - plaque au format portail : numéro d'enregistrement, LETTRE ARABE lue
 *    sur la carte grise, préfecture. La lettre arabe se choisit dans une
 *    liste de lettres arabes ; elle n'est JAMAIS déduite automatiquement ;
 *  - la table de conversion latin → arabe (renseignée par l'agence, vide
 *    par défaut) ne fournit qu'une SUGGESTION NON BLOQUANTE : toute lettre
 *    non reconnue est signalée ;
 *  - dès que la plaque actuelle (ex. 13579-K-9) est saisie, on propose de
 *    préremplir numéro et préfecture ; la lettre arabe reste à confirmer
 *    à la main ;
 *  - type de contrat : « achat » si l'agence est propriétaire, « location »
 *    sinon (dates de début et de fin obligatoires dans ce cas) ;
 *  - date d'achat : première mise en circulation au Maroc (neuf) ou date
 *    de mutation (achat après mutation) ;
 *  - statut portail SAISI MANUELLEMENT (jamais synchronisé).
 *
 * Contrôlé : le parent (VehicleFormDialog) porte l'état et envoie les
 * données via PATCH /api/tasrih/vehicles/[id] après l'enregistrement
 * principal — les deux étapes restent indépendantes.
 */

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { AppIcon } from "@/components/shared/app-icon";
import {
  ARABIC_PLATE_LETTERS,
  TASRIH_CONTRACT_TYPES,
  TASRIH_CONTRACT_TYPE_LABELS,
  TASRIH_CONTRACT_TYPE_LABELS_AR,
  TASRIH_FIELD_LABELS,
  TASRIH_FIELD_LABELS_AR,
  TASRIH_PLATE_TEST_DATA_NOTICE,
  TASRIH_PLATE_TEST_DATA_NOTICE_AR,
  TASRIH_VEHICLE_STATUSES,
  TASRIH_VEHICLE_STATUS_LABELS,
  TASRIH_VEHICLE_STATUS_LABELS_AR,
  TASRIH_VEHICLE_UNSYNCED_NOTICE,
  TASRIH_VEHICLE_UNSYNCED_NOTICE_AR,
  assessTasrihCompleteness,
  parseCurrentPlate,
  portalPlate,
  suggestArabicLetter,
  type PlateLetterMapping,
} from "@/lib/tasrih/vehicles";

// ------------------------- Valeur du bloc (formulaire) -----------------------

export interface TasrihVehicleFormValue {
  plateNumber: string;
  plateLetterAr: string;
  plateWilaya: string;
  /** "" | "achat" | "location" */
  tasrihContractType: string;
  /** Dates au format <input type="date"> : "YYYY-MM-DD" ou "". */
  firstRegistrationDate: string;
  mutationDate: string;
  tasrihPurchaseDate: string;
  contractStart: string;
  contractEnd: string;
  /** Statut portail saisi manuellement ("A_AJOUTER" par défaut). */
  tasrihVehicleStatus: string;
  tasrihRejectReason: string;
}

export function emptyTasrihVehicleFormValue(): TasrihVehicleFormValue {
  return {
    plateNumber: "",
    plateLetterAr: "",
    plateWilaya: "",
    tasrihContractType: "",
    firstRegistrationDate: "",
    mutationDate: "",
    tasrihPurchaseDate: "",
    contractStart: "",
    contractEnd: "",
    tasrihVehicleStatus: "A_AJOUTER",
    tasrihRejectReason: "",
  };
}

/** ISO (ou Date) → "YYYY-MM-DD" pour les <input type="date">. */
function toDateString(value: Date | string | null | undefined): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

export function tasrihFormValueFromVehicle(vehicle: {
  plateNumber?: string | null;
  plateLetterAr?: string | null;
  plateWilaya?: string | null;
  tasrihContractType?: string | null;
  firstRegistrationDate?: Date | string | null;
  mutationDate?: Date | string | null;
  tasrihPurchaseDate?: Date | string | null;
  contractStart?: Date | string | null;
  contractEnd?: Date | string | null;
  tasrihVehicleStatus?: string | null;
  tasrihRejectReason?: string | null;
} | null): TasrihVehicleFormValue {
  const empty = emptyTasrihVehicleFormValue();
  if (!vehicle) return empty;
  return {
    plateNumber: vehicle.plateNumber || "",
    plateLetterAr: vehicle.plateLetterAr || "",
    plateWilaya: vehicle.plateWilaya || "",
    tasrihContractType: vehicle.tasrihContractType || "",
    firstRegistrationDate: toDateString(vehicle.firstRegistrationDate),
    mutationDate: toDateString(vehicle.mutationDate),
    tasrihPurchaseDate: toDateString(vehicle.tasrihPurchaseDate),
    contractStart: toDateString(vehicle.contractStart),
    contractEnd: toDateString(vehicle.contractEnd),
    tasrihVehicleStatus: vehicle.tasrihVehicleStatus || "A_AJOUTER",
    tasrihRejectReason: vehicle.tasrihRejectReason || "",
  };
}

/** Payload PATCH : "" → null (remise à zéro), dates "YYYY-MM-DD" ou null. */
export function tasrihFormValueToPayload(value: TasrihVehicleFormValue) {
  return {
    plateNumber: value.plateNumber.trim() || null,
    plateLetterAr: value.plateLetterAr || null,
    plateWilaya: value.plateWilaya.trim() || null,
    tasrihContractType: value.tasrihContractType || null,
    firstRegistrationDate: value.firstRegistrationDate || null,
    mutationDate: value.mutationDate || null,
    tasrihPurchaseDate: value.tasrihPurchaseDate || null,
    contractStart: value.contractStart || null,
    contractEnd: value.contractEnd || null,
    tasrihVehicleStatus: value.tasrihVehicleStatus || null,
    tasrihRejectReason: value.tasrihRejectReason.trim() || null,
  };
}

// --------------------------------- Bloc -------------------------------------

export function TasrihVehicleFormBlock({
  value,
  onChange,
  currentPlate,
  vin,
}: {
  value: TasrihVehicleFormValue;
  /** Mise à jour partielle de l'état contrôlé. */
  onChange: (patch: Partial<TasrihVehicleFormValue>) => void;
  /** Plaque actuelle saisie dans le formulaire (ex. « 13579-K-9 »). */
  currentPlate: string;
  /** VIN / châssis saisi dans le formulaire (pour le badge de complétude). */
  vin: string;
}) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [letterMap, setLetterMap] = useState<PlateLetterMapping[]>([]);

  // Table de conversion (suggestion non bloquante, vide par défaut).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/tasrih/letter-map", { credentials: "include" });
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled) setLetterMap(json.items || []);
      } catch {
        /* pas de suggestion : la lettre se lit sur la carte grise */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Complétude en direct (les dates au format "YYYY-MM-DD" sont comprises
  // par la fonction pure partagée avec l'export serveur).
  const completeness = useMemo(
    () =>
      assessTasrihCompleteness({
        plateNumber: value.plateNumber,
        plateLetterAr: value.plateLetterAr,
        plateWilaya: value.plateWilaya,
        vin,
        tasrihPurchaseDate: value.tasrihPurchaseDate || null,
        tasrihContractType: value.tasrihContractType || null,
        contractStart: value.contractStart || null,
        contractEnd: value.contractEnd || null,
      }),
    [value, vin]
  );

  const fieldLabels = ar ? TASRIH_FIELD_LABELS_AR : TASRIH_FIELD_LABELS;

  // Plaque actuelle exploitable ? (ex. « 13579-K-9 ») → préremplissage du
  // numéro et de la préfecture proposé. La lettre arabe n'est JAMAIS
  // préremplie : elle doit être lue sur la carte grise.
  const parsedPlate = useMemo(() => parseCurrentPlate(currentPlate), [currentPlate]);
  const showPrefill =
    !!parsedPlate &&
    (!value.plateNumber.trim() || !value.plateWilaya.trim()) &&
    (parsedPlate.number !== value.plateNumber.trim() ||
      parsedPlate.wilaya !== value.plateWilaya.trim());

  // Suggestion de lettre arabe (uniquement indicatif, jamais bloquante).
  const latinLetter = parsedPlate?.latinLetter || "";
  const letterSuggestion = suggestArabicLetter(latinLetter, letterMap);

  const preview = portalPlate(value, currentPlate);

  return (
    <div
      className="space-y-3 rounded-lg border border-info/25 bg-info/5 p-3"
      dir={ar ? "rtl" : "ltr"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-info">
          <AppIcon name="attention" size="sm" />
          Tasrih-Saeq
        </p>
        {/* Badge de complétude en direct */}
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
            completeness.complete
              ? "bg-success/10 text-success"
              : "bg-warning-bg dark:bg-warning/15 text-warning"
          )}
        >
          {completeness.complete ? (
            <>
              <AppIcon name="success" size="sm" />
              {ar ? "مكتمل" : "Complet"}
            </>
          ) : (
            <>
              <AppIcon name="warning" size="sm" />
              {ar ? "غير مكتمل" : "Incomplet"}
            </>
          )}
        </span>
      </div>

      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
        <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
        <span>
          {ar ? TASRIH_VEHICLE_UNSYNCED_NOTICE_AR : TASRIH_VEHICLE_UNSYNCED_NOTICE}.
          {" "}
          {ar
            ? "تُقرأ الحروف العربية من البطاقة الرمادية."
            : "La lettre arabe se lit sur la carte grise."}
        </span>
      </p>

      {/* Avertissement : formats de plaque actuels = données de test */}
      <p className="flex items-start gap-1.5 rounded-md border border-warning-border dark:border-warning/30 bg-warning-bg dark:bg-warning/10 p-2 text-[11px] text-warning">
        <AppIcon name="warning" size="sm" className="mt-0.5 shrink-0" />
        <span>
          {ar ? TASRIH_PLATE_TEST_DATA_NOTICE_AR : TASRIH_PLATE_TEST_DATA_NOTICE}
        </span>
      </p>

      {/* Plaque au format portail : numéro, lettre arabe, préfecture */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="tasrih-plate-number" className="text-xs">
            {ar ? "رقم التسجيل" : "Numéro d'enregistrement"} *
          </Label>
          <Input
            id="tasrih-plate-number"
            inputMode="numeric"
            value={value.plateNumber}
            onChange={(e) => onChange({ plateNumber: e.target.value })}
            placeholder="13579"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tasrih-plate-letter" className="text-xs">
            {ar ? "الحرف العربي" : "Lettre arabe"} *
          </Label>
          <Select
            value={value.plateLetterAr || "none"}
            onValueChange={(v) => onChange({ plateLetterAr: v === "none" ? "" : v })}
          >
            <SelectTrigger id="tasrih-plate-letter">
              <SelectValue placeholder={ar ? "من البطاقة الرمادية" : "Sur la carte grise"} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">
                {ar ? "غير محدد" : "— Non renseignée —"}
              </SelectItem>
              {ARABIC_PLATE_LETTERS.map((letter) => (
                <SelectItem key={letter} value={letter}>
                  {letter}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tasrih-plate-wilaya" className="text-xs">
            {ar ? "العمالة / الإقليم" : "Préfecture"} *
          </Label>
          <Input
            id="tasrih-plate-wilaya"
            inputMode="numeric"
            value={value.plateWilaya}
            onChange={(e) => onChange({ plateWilaya: e.target.value })}
            placeholder="9"
          />
        </div>
      </div>

      {/* Préremplissage depuis la plaque actuelle + suggestion de lettre */}
      {parsedPlate && (
        <div className="space-y-1.5 rounded-md border border-border bg-card p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">
              {ar
                ? `اللوحة الحالية « ${currentPlate} » ← رقم ${parsedPlate.number}، العمالة ${parsedPlate.wilaya}`
                : `Plaque actuelle « ${currentPlate} » → numéro ${parsedPlate.number}, préfecture ${parsedPlate.wilaya}`}
            </p>
            {showPrefill && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 gap-1 px-2 text-[11px]"
                onClick={() =>
                  onChange({
                    plateNumber: parsedPlate.number,
                    plateWilaya: parsedPlate.wilaya,
                  })
                }
              >
                <AppIcon name="magic" size="sm" />
                {ar ? "تعبئة مسبقة" : "Préremplir"}
              </Button>
            )}
          </div>
          {/* Lettre latine détectée : suggestion NON BLOQUANTE ou signal. */}
          <p
            className={cn(
              "flex items-start gap-1.5 text-[11px]",
              value.plateLetterAr ? "text-muted-foreground" : letterSuggestion ? "text-info" : "text-warning"
            )}
          >
            <AppIcon name="info" size="sm" className="mt-0.5 shrink-0" />
            <span>
              {letterSuggestion ? (
                ar
                  ? `اقتراح غير ملزم للحرف اللاتيني « ${latinLetter} » : « ${letterSuggestion} » — يجب التأكد منه على البطاقة الرمادية.`
                  : `Suggestion non bloquante pour la lettre latine « ${latinLetter} » : « ${letterSuggestion} » — à confirmer sur la carte grise.`
              ) : (
                ar
                  ? `الحرف اللاتيني « ${latinLetter} » غير معروف في جدول التحويل — الحرف العربي يُقرأ يدويًا من البطاقة الرمادية.`
                  : `Lettre latine « ${latinLetter} » non reconnue dans la table de conversion — la lettre arabe doit être lue manuellement sur la carte grise.`
              )}
            </span>
          </p>
        </div>
      )}

      {/* Aperçu plaque portail */}
      {preview && (
        <p className="text-[11px] text-muted-foreground">
          {ar ? "تنسيق البوابة" : "Format portail"} :{" "}
          <span className="plate-chip" dir="ltr">
            {preview}
          </span>
        </p>
      )}

      {/* Champs manquants / invalides */}
      {!completeness.complete && (
        <p className="rounded-md bg-warning-bg dark:bg-warning/10 p-2 text-[11px] text-warning">
          {ar ? "حقول ناقصة أو غير صالحة" : "Champs manquants ou invalides"} :{" "}
          {completeness.missing.map((f) => fieldLabels[f]).join(" · ")}
          {completeness.invalid.map((f) => fieldLabels[f]).length > 0 && " ⚠"}
        </p>
      )}

      {/* Type de contrat */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tasrih-contract-type" className="text-xs">
            {ar ? "نوع العقد" : "Type de contrat"} *
          </Label>
          <Select
            value={value.tasrihContractType || "none"}
            onValueChange={(v) => onChange({ tasrihContractType: v === "none" ? "" : v })}
          >
            <SelectTrigger id="tasrih-contract-type">
              <SelectValue
                placeholder={ar ? "شراء أو كراء" : "Achat ou location"}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">
                {ar ? "غير محدد" : "— Non renseigné —"}
              </SelectItem>
              {TASRIH_CONTRACT_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {ar ? TASRIH_CONTRACT_TYPE_LABELS_AR[type] : TASRIH_CONTRACT_TYPE_LABELS[type]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            {ar
              ? "« شراء » إذا كانت الوكالة مالكة، « كراء » خلاف ذلك."
              : "« Achat » si l'agence est propriétaire, « location » sinon."}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tasrih-purchase-date" className="text-xs">
            {ar ? "تاريخ الشراء" : "Date d'achat"} *
          </Label>
          <Input
            id="tasrih-purchase-date"
            type="date"
            value={value.tasrihPurchaseDate}
            onChange={(e) => onChange({ tasrihPurchaseDate: e.target.value })}
          />
          <p className="text-[11px] text-muted-foreground">
            {ar
              ? "تاريخ أول دخول للخدمة بالمغرب إذا كانت جديدة، أو تاريخ التحويل إذا اشتُريت بعد تحويل."
              : "Première mise en circulation au Maroc (neuf) ou date de mutation (achat après mutation)."}
          </p>
        </div>
      </div>

      {/* Source de la date d'achat + report en un clic */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tasrih-first-reg" className="text-xs">
            {ar ? "أول دخول للخدمة (جديد)" : "1ʳᵉ mise en circulation (neuf)"}
          </Label>
          <div className="flex gap-2">
            <Input
              id="tasrih-first-reg"
              type="date"
              value={value.firstRegistrationDate}
              onChange={(e) => onChange({ firstRegistrationDate: e.target.value })}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0 gap-1 text-[11px]"
              disabled={!value.firstRegistrationDate}
              title={
                ar
                  ? "استعمال هذا التاريخ كتاريخ شراء"
                  : "Utiliser cette date comme date d'achat"
              }
              onClick={() => onChange({ tasrihPurchaseDate: value.firstRegistrationDate })}
            >
              <AppIcon name="magic" size="sm" />
              {ar ? "استعمال" : "Utiliser"}
            </Button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tasrih-mutation" className="text-xs">
            {ar ? "تاريخ التحويل" : "Date de mutation"}
          </Label>
          <div className="flex gap-2">
            <Input
              id="tasrih-mutation"
              type="date"
              value={value.mutationDate}
              onChange={(e) => onChange({ mutationDate: e.target.value })}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0 gap-1 text-[11px]"
              disabled={!value.mutationDate}
              title={
                ar
                  ? "استعمال هذا التاريخ كتاريخ شراء"
                  : "Utiliser cette date comme date d'achat"
              }
              onClick={() => onChange({ tasrihPurchaseDate: value.mutationDate })}
            >
              <AppIcon name="magic" size="sm" />
              {ar ? "استعمال" : "Utiliser"}
            </Button>
          </div>
        </div>
      </div>

      {/* Période de location — obligatoire si contrat = location */}
      {value.tasrihContractType === "location" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-contract-start" className="text-xs">
              {ar ? "بداية عقد الكراء" : "Début de contrat"} *
            </Label>
            <Input
              id="tasrih-contract-start"
              type="date"
              value={value.contractStart}
              onChange={(e) => onChange({ contractStart: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-contract-end" className="text-xs">
              {ar ? "نهاية عقد الكراء" : "Fin de contrat"} *
            </Label>
            <Input
              id="tasrih-contract-end"
              type="date"
              value={value.contractEnd}
              onChange={(e) => onChange({ contractEnd: e.target.value })}
            />
            {value.contractStart &&
              value.contractEnd &&
              new Date(value.contractEnd) <= new Date(value.contractStart) && (
                <p className="text-[11px] text-destructive">
                  {ar
                    ? "نهاية العقد يجب أن تكون بعد بدايته."
                    : "La fin de contrat doit suivre le début."}
                </p>
              )}
          </div>
        </div>
      )}

      {/* Statut portail (saisi manuellement) + motif de rejet */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tasrih-vehicle-status" className="text-xs">
            {ar ? "حالة البوابة (يدويًا)" : "Statut portail (manuel)"} *
          </Label>
          <Select
            value={value.tasrihVehicleStatus}
            onValueChange={(v) => onChange({ tasrihVehicleStatus: v })}
          >
            <SelectTrigger id="tasrih-vehicle-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASRIH_VEHICLE_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {ar
                    ? TASRIH_VEHICLE_STATUS_LABELS_AR[status]
                    : TASRIH_VEHICLE_STATUS_LABELS[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {value.tasrihVehicleStatus === "REJETE" && (
          <div className="space-y-1.5">
            <Label htmlFor="tasrih-reject-reason" className="text-xs">
              {ar ? "سبب الرفض (إجباري)" : "Motif de rejet (obligatoire)"} *
            </Label>
            <Textarea
              id="tasrih-reject-reason"
              rows={2}
              value={value.tasrihRejectReason}
              onChange={(e) => onChange({ tasrihRejectReason: e.target.value })}
              placeholder={
                ar
                  ? "السبب المعروض على البوابة، يجب تصحيحه"
                  : "Motif affiché par le portail, à corriger"
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
