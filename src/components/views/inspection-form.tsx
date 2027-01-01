"use client";

import { useI18n , localizeApiError } from "@/lib/i18n";

import { useState, useRef } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/sonner-util";
import { formatNumber } from "@/lib/format";
import { SignaturePad } from "@/components/shared/signature-pad";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";

// Items de la checklist avec icônes
const CHECKLIST_ITEMS: { key: string; label: string; icon: AppIconName }[] = [
  { key: "body", label: "Carrosserie", icon: "vehicle" },
  { key: "tires", label: "Pneus", icon: "tyre" },
  { key: "interior", label: "Intérieur / Sièges", icon: "seat" },
  { key: "lights", label: "Éclairages / Feux", icon: "idea" },
  { key: "mirrors", label: "Rétroviseurs", icon: "plate" },
  { key: "wipers", label: "Essuie-glaces", icon: "fluid" },
  { key: "glass", label: "Vitres / Pare-brise", icon: "square" },
  { key: "tools", label: "Outillage / Roue de secours", icon: "maintenance" },
];

const STATUS_OPTIONS = [
  { value: "good", label: "Bon état", color: "bg-success/10 text-success", active: "bg-success/25", dot: "bg-success" },
  { value: "issue", label: "Anomalie", color: "bg-warning-bg dark:bg-warning/10 text-warning", active: "bg-warning/25", dot: "bg-warning-strong" },
  { value: "broken", label: "Cassé / HS", color: "bg-destructive/10 text-destructive", active: "bg-destructive/25", dot: "bg-destructive" },
];

const LOCATIONS = ["Avant gauche", "Avant droit", "Arrière gauche", "Arrière droit", "Capot", "Coffre", "Toit", "Portière gauche", "Portière droite", "Pare-brise", "Intérieur", "Autre"];
const SEVERITIES = [
  { value: "minor", label: "Mineur" },
  { value: "major", label: "Majeur" },
  { value: "critical", label: "Critique" },
];

interface Damage {
  description: string;
  severity: string;
  location: string;
  photo?: string;
}

interface InspectionFormDialogProps {
  reservationId: string;
  type: "checkout" | "checkin";
  vehicle: { brand: string; model: string; plate: string; mileage: number; fuelType: string };
  clientName: string;
  defaultMileage: number;
  departureNotice?: React.ReactNode;
  onClose: () => void;
  onSaved: () => void;
}

export function InspectionFormDialog({
  reservationId,
  type,
  vehicle,
  clientName,
  defaultMileage,
  departureNotice,
  onClose,
  onSaved,
}: InspectionFormDialogProps) {
  const { t: trUi , lang } = useI18n();
  const [saving, setSaving] = useState(false);
  const [mileage, setMileage] = useState(defaultMileage);
  const [fuelLevel, setFuelLevel] = useState(8);
  const [checklist, setChecklist] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    CHECKLIST_ITEMS.forEach((item) => { init[item.key] = "good"; });
    return init;
  });
  const [checklistNotes, setChecklistNotes] = useState<Record<string, string>>({});
  const [damages, setDamages] = useState<Damage[]>([]);
  const [notes, setNotes] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [inspectedBy] = useState("Agent AHMED-RED-CARS");

  // Pour ajouter un dommage
  const [newDamage, setNewDamage] = useState<Damage>({ description: "", severity: "minor", location: "Avant gauche" });

  const handleSubmit = async () => {
    if (!signature) {
      toast.error(trUi("message.veuillez_apposer_votre_signature"));
      return;
    }
    if (mileage < 0) {
      toast.error(trUi("message.kilometrage_invalide"));
      return;
    }

    setSaving(true);
    try {
      // Construire l'objet checklist avec notes
      const fullChecklist: Record<string, string> = { ...checklist };
      Object.entries(checklistNotes).forEach(([k, v]) => {
        if (v) fullChecklist[`${k}_notes`] = v;
      });

      const res = await fetch(`/api/reservations/${reservationId}/inspection`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          mileage,
          fuelLevel,
          checklist: fullChecklist,
          damages,
          notes,
          signature,
          inspectedBy,
        }),
      });

      if (res.ok) {
        toast.success(trUi(type === "checkout" ? "action.inspection_checkout" : "action.inspection_checkin"));
        onSaved();
      } else {
        const err = await res.json();
        toast.error(localizeApiError(err.error, lang) || trUi("message.erreur"));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent layout="sections" data-inspection-form="" className="max-w-3xl max-h-[92vh] w-[95vw] sm:w-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            État des lieux de {type === "checkout" ? "départ" : "retour"}
          </DialogTitle>
          <DialogDescription>
            {vehicle.brand} {vehicle.model} · {vehicle.plate} · Locataire : {clientName}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5">
        {type === "checkout" && departureNotice}
        <div className="space-y-5">
          {/* Relevés principaux */}
          <section className="rounded-lg p-4 bg-surface-card">
            <h3 className="mb-3 text-sm font-semibold flex items-center gap-2">
              <AppIcon name="mileage" tone="brand" size="sm" /> {trUi("ui.releves_du_vehicule")}
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="mileage" className="flex items-center gap-1.5">
                  <AppIcon name="mileage" size="sm" /> {trUi("ui.kilometrage_releve_km")}
                </Label>
                <Input
                  id="mileage"
                  type="number"
                  value={mileage}
                  onChange={(e) => setMileage(parseInt(e.target.value) || 0)}
                  className="text-lg font-semibold"
                />
                <p className="text-ck-meta tabular-nums text-muted-foreground">
                  {trUi("ui.kilometrage_actuel")} {formatNumber(vehicle.mileage)} {trUi("ui.km")}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label id="fuel-level-label" className="flex items-center gap-1.5">
                  <AppIcon name="fuel" size="sm" /> {trUi("ui.niveau_de_carburant")}
                </Label>
                <FuelGauge level={fuelLevel} onChange={setFuelLevel} />
              </div>
            </div>
          </section>

          {/* Checklist */}
          <section className="rounded-lg p-4 bg-surface-card">
            <h3 className="mb-3 text-sm font-semibold flex items-center gap-2">
              <AppIcon name="success" tone="brand" size="sm" /> {trUi("ui.etat_du_vehicule")}
            </h3>
            <div className="space-y-2">
              {CHECKLIST_ITEMS.map((item) => {
                const status = checklist[item.key];
                return (
                  <div key={item.key} className="rounded-md bg-surface-card/60 p-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex min-w-[180px] items-center gap-2">
                        <AppIcon name={item.icon} tone="neutral" size="sm" />
                        <span className="text-sm font-medium">{item.label}</span>
                      </div>
                      <div className="flex gap-1.5">
                        {STATUS_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            aria-pressed={status === opt.value}
                            onClick={() => setChecklist({ ...checklist, [item.key]: opt.value })}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)]",
                              status === opt.value
                                ? cn(opt.color, opt.active)
                                : "bg-surface-field text-muted-foreground hover:bg-surface-card-hover"
                            )}
                          >
                            <span className={cn("h-1.5 w-1.5 rounded-full", opt.dot)} />
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {status !== "good" && (
                      <Input
                        aria-label={`Observation sur ${item.label.toLowerCase()}`}
                        placeholder={`Observation sur ${item.label.toLowerCase()}...`}
                        value={checklistNotes[item.key] || ""}
                        onChange={(e) => setChecklistNotes({ ...checklistNotes, [item.key]: e.target.value })}
                        className="mt-2 h-8 text-xs"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Dommages */}
          <section className="rounded-lg p-4 bg-surface-card">
            <h3 className="mb-3 text-sm font-semibold flex items-center gap-2">
              <AppIcon name="alert" tone="warning" size="sm" /> Dommages constatés ({damages.length})
            </h3>
            {damages.length > 0 && (
              <div className="mb-3 space-y-2">
                {damages.map((d, idx) => (
                  <div key={idx} className="flex items-center gap-3 rounded-md bg-surface-card/60 p-3">
                    {d.photo ? (
                      <img src={d.photo} alt="" width={48} height={48} className="h-12 w-12 rounded object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded bg-surface-field">
                        <AppIcon name="camera" tone="neutral" size="sm" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-ck-micro">{d.location}</Badge>
                        <Badge className={cn(
                          "text-ck-micro",
                          d.severity === "minor" && "bg-warning-bg dark:bg-warning/10 text-warning",
                          d.severity === "major" && "bg-warning-bg dark:bg-warning/10 text-warning",
                          d.severity === "critical" && "bg-destructive/10 text-destructive"
                        )}>
                          {SEVERITIES.find((s) => s.value === d.severity)?.label}
                        </Badge>
                      </div>
                      <p className="mt-1 truncate text-xs">{d.description}</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Supprimer le dommage (${d.location})`}
                      className="h-9 w-9 text-danger hover:bg-danger-soft"
                      onClick={() => setDamages(damages.filter((_, i) => i !== idx))}
                    >
                      <AppIcon name="delete" size="sm" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Ajouter un dommage */}
            <div className="rounded-md p-3 space-y-2 bg-surface-card">
              <p className="text-xs font-medium text-muted-foreground">{trUi("ui.ajouter_un_dommage")}</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Input
                  aria-label={trUi("ui.description_ex_rayure_portiere")}
                  placeholder={trUi("ui.description_ex_rayure_portiere")}
                  value={newDamage.description}
                  onChange={(e) => setNewDamage({ ...newDamage, description: e.target.value })}
                  className="text-xs h-8"
                />
                <select
                  aria-label={trUi("ui.emplacement_du_dommage")}
                  className="h-8 rounded-md bg-surface-field px-2 text-xs"
                  value={newDamage.location}
                  onChange={(e) => setNewDamage({ ...newDamage, location: e.target.value })}
                >
                  {LOCATIONS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <select
                  aria-label={trUi("ui.gravite_du_dommage")}
                  className="h-8 rounded-md bg-surface-field px-2 text-xs"
                  value={newDamage.severity}
                  onChange={(e) => setNewDamage({ ...newDamage, severity: e.target.value })}
                >
                  {SEVERITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <PhotoUploader
                  onPhoto={(photo) => setNewDamage({ ...newDamage, photo })}
                  photo={newDamage.photo}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  disabled={!newDamage.description.trim()}
                  onClick={() => {
                    setDamages([...damages, newDamage]);
                    setNewDamage({ description: "", severity: "minor", location: "Avant gauche" });
                  }}
                >
                  <AppIcon name="add" size="sm" /> {trUi("common.add")}
                </Button>
              </div>
            </div>
          </section>

          {/* Notes */}
          <section className="space-y-1.5">
            <Label htmlFor="notes">{trUi("ui.observations_complementaires")}</Label>
            <Textarea
              id="notes"
              placeholder={trUi("ui.notes_libres_sur_l_etat_du_vehicule_accessoires_manquants_et")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </section>

          {/* Signature */}
          <section className="rounded-lg p-4 bg-surface-card">
            <h3 className="mb-2 text-sm font-semibold flex items-center gap-2">
              <AppIcon name="signature" tone="brand" size="sm" /> {trUi("ui.signature_du_locataire")}
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              {trUi("ui.le_locataire_reconnait_avoir_verifie_l_etat_du_vehicule_et_c")}
            </p>
            <SignaturePad onChange={setSignature} />
          </section>
        </div>

        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>{trUi("common.cancel")}</Button>
          {/* État des lieux = action opérationnelle neutre (noir), pas une
              action de marque : le navy reste réservé aux accents. */}
          <Button type="button" variant="ink" disabled={saving || !signature} onClick={handleSubmit} className="gap-1.5">
            <AppIcon name="save" size="sm" />
            {saving ? "Enregistrement..." : "Valider l'état des lieux"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============ Composant: Jauge de carburant ============
function FuelGauge({ level, onChange }: { level: number; onChange: (l: number) => void }) {
  const { t: trUi } = useI18n();
  return (
    <div>
      <div role="radiogroup" aria-labelledby="fuel-level-label" className="flex items-center gap-1">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={level === i}
            aria-label={`Niveau de carburant ${i} sur 8${i === 0 ? " (vide)" : i === 8 ? " (plein)" : ""}`}
            data-compact="true"
            onClick={() => onChange(i)}
            className={cn(
              "h-8 flex-1 rounded-sm transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45",
              i < level ? "bg-primary" : "bg-surface-field hover:bg-surface-hover dark:hover:bg-surface-field/80"
            )}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-ck-meta tabular-nums text-muted-foreground">
        <span>{trUi("ui.vide")}</span>
        <span className="font-semibold text-primary">{level}/8 {level === 8 ? "(Plein)" : level === 0 ? "(Vide)" : ""}</span>
        <span>{trUi("ui.plein")}</span>
      </div>
    </div>
  );
}

// ============ Composant: Upload photo (base64) ============
function PhotoUploader({ onPhoto, photo }: { onPhoto: (p?: string) => void; photo?: string }) {
  const { t: trUi } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      toast.error(trUi("message.image_trop_volumineuse_max_2mb"));
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      onPhoto(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  return (
    <>
      <input ref={inputRef} type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" />
      {photo ? (
        <div className="relative h-9 w-9">
          <img src={photo} alt="" width={36} height={36} className="h-9 w-9 rounded object-cover" />
          <button
            type="button"
            data-compact="true"
            aria-label={trUi("ui.retirer_la_photo")}
            onClick={() => onPhoto(undefined)}
            className="absolute -end-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-danger text-danger-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45"
          >
            <AppIcon name="close" size="sm" />
          </button>
        </div>
      ) : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-1.5"
          onClick={() => inputRef.current?.click()}
        >
          <AppIcon name="camera" size="sm" /> {trUi("ui.photo")}
        </Button>
      )}
    </>
  );
}
