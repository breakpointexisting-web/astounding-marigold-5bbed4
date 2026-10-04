"use client";

/**
 * Bloc « Tasrih-Saeq » en lecture seule — affiché dans la fiche véhicule
 * (VehicleDetailDialog). Reprend les champs de la phase 2 : plaque au format
 * portail (copiable), complétude, contrat, dates et statut portail saisi
 * manuellement (jamais synchronisé avec le portail).
 */

import { useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, Info, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/sonner-util";
import {
  TASRIH_CONTRACT_TYPE_LABELS,
  TASRIH_CONTRACT_TYPE_LABELS_AR,
  TASRIH_FIELD_LABELS,
  TASRIH_FIELD_LABELS_AR,
  TASRIH_VEHICLE_STATUS_COLORS,
  TASRIH_VEHICLE_STATUS_LABELS,
  TASRIH_VEHICLE_STATUS_LABELS_AR,
  TASRIH_VEHICLE_UNSYNCED_NOTICE,
  TASRIH_VEHICLE_UNSYNCED_NOTICE_AR,
  assessTasrihCompleteness,
  portalPlate,
  resolveTasrihVehicleStatus,
} from "@/lib/tasrih/vehicles";

export interface TasrihVehicleInfoData {
  plate: string;
  vin?: string | null;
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
}

export function TasrihVehicleInfoBlock({ vehicle }: { vehicle: TasrihVehicleInfoData }) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [copied, setCopied] = useState(false);

  const status = resolveTasrihVehicleStatus(vehicle.tasrihVehicleStatus);
  const statusLabel = ar
    ? TASRIH_VEHICLE_STATUS_LABELS_AR[status]
    : TASRIH_VEHICLE_STATUS_LABELS[status];
  const completeness = assessTasrihCompleteness(vehicle);
  const fieldLabels = ar ? TASRIH_FIELD_LABELS_AR : TASRIH_FIELD_LABELS;
  const plate = portalPlate(vehicle, vehicle.plate);
  const contract = vehicle.tasrihContractType;

  const copyPlate = async () => {
    try {
      await navigator.clipboard.writeText(plate);
      setCopied(true);
      toast(ar ? "تم النسخ" : "Copié");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast(ar ? "النسخ غير ممكن" : "Copie impossible");
    }
  };

  return (
    <div
      className="space-y-3 rounded-lg border border-info/25 bg-info/5 p-3"
      dir={ar ? "rtl" : "ltr"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-info">
          <ShieldAlert className="h-3.5 w-3.5" />
          Tasrih-Saeq
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
              TASRIH_VEHICLE_STATUS_COLORS[status]
            )}
          >
            {statusLabel}
          </span>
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
                <CheckCircle2 className="h-3.5 w-3.5" />
                {ar ? "مكتمل" : "Complet"}
              </>
            ) : (
              <>
                <AlertTriangle className="h-3.5 w-3.5" />
                {ar ? "غير مكتمل" : "Incomplet"}
              </>
            )}
          </span>
        </div>
      </div>

      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{ar ? TASRIH_VEHICLE_UNSYNCED_NOTICE_AR : TASRIH_VEHICLE_UNSYNCED_NOTICE}.</span>
      </p>

      {/* Plaque au format du portail (copiable) */}
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-muted-foreground">
            {ar ? "اللوحة (تنسيق البوابة)" : "Plaque (format portail)"}
          </p>
          <p className="truncate text-sm font-medium" dir="ltr">
            {plate || "—"}
          </p>
        </div>
        {plate && (
          <button
            type="button"
            onClick={copyPlate}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-hover dark:hover:bg-muted hover:text-foreground"
            aria-label={ar ? "نسخ اللوحة" : "Copier la plaque"}
            title={ar ? "نسخ اللوحة" : "Copier la plaque"}
          >
            {copied ? <Check className="h-4 w-4 text-success" /> : <Copy className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Champs manquants / invalides */}
      {!completeness.complete && (
        <p className="rounded-md bg-warning-bg dark:bg-warning/10 p-2 text-[11px] text-warning">
          {ar ? "حقول ناقصة أو غير صالحة" : "Champs manquants ou invalides"} :{" "}
          {completeness.missing.map((f) => fieldLabels[f]).join(" · ")}
        </p>
      )}

      {/* Contrat et dates */}
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div>
          <p className="text-muted-foreground">{ar ? "نوع العقد" : "Type de contrat"}</p>
          <p className="font-medium">
            {contract === "achat" || contract === "location"
              ? ar
                ? TASRIH_CONTRACT_TYPE_LABELS_AR[contract]
                : TASRIH_CONTRACT_TYPE_LABELS[contract]
              : "—"}
          </p>
        </div>
        <div>
          <p className="text-muted-foreground">{ar ? "تاريخ الشراء" : "Date d'achat"}</p>
          <p className="font-medium">
            {vehicle.tasrihPurchaseDate ? formatDate(vehicle.tasrihPurchaseDate) : "—"}
          </p>
        </div>
        {contract === "location" && (
          <>
            <div>
              <p className="text-muted-foreground">{ar ? "بداية الكراء" : "Début location"}</p>
              <p className="font-medium">
                {vehicle.contractStart ? formatDate(vehicle.contractStart) : "—"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">{ar ? "نهاية الكراء" : "Fin location"}</p>
              <p className="font-medium">
                {vehicle.contractEnd ? formatDate(vehicle.contractEnd) : "—"}
              </p>
            </div>
          </>
        )}
        {contract !== "location" && (
          <>
            <div>
              <p className="text-muted-foreground">
                {ar ? "أول دخول للخدمة" : "1ʳᵉ mise en circulation"}
              </p>
              <p className="font-medium">
                {vehicle.firstRegistrationDate ? formatDate(vehicle.firstRegistrationDate) : "—"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">{ar ? "تاريخ التحويل" : "Date de mutation"}</p>
              <p className="font-medium">
                {vehicle.mutationDate ? formatDate(vehicle.mutationDate) : "—"}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Motif de rejet portail */}
      {status === "REJETE" && (
        <p className="rounded-md bg-destructive/10 p-2 text-xs text-destructive">
          {ar ? "سبب الرفض" : "Motif de rejet"} : {vehicle.tasrihRejectReason || "—"}
        </p>
      )}
    </div>
  );
}
