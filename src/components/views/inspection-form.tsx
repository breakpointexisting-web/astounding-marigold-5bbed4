"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  Dialog,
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
import {
  Fuel,
  Gauge,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Plus,
  Trash2,
  Eraser,
  Save,
  Camera,
  X,
  PenLine,
  Car,
  Disc,
  Armchair,
  Lightbulb,
  RectangleHorizontal,
  Square,
  Wrench,
  Droplets,
} from "lucide-react";
import { toast } from "@/lib/sonner-util";
import { formatNumber } from "@/lib/format";

// Items de la checklist avec icônes
const CHECKLIST_ITEMS: { key: string; label: string; icon: typeof Car }[] = [
  { key: "body", label: "Carrosserie", icon: Car },
  { key: "tires", label: "Pneus", icon: Disc },
  { key: "interior", label: "Intérieur / Sièges", icon: Armchair },
  { key: "lights", label: "Éclairages / Feux", icon: Lightbulb },
  { key: "mirrors", label: "Rétroviseurs", icon: RectangleHorizontal },
  { key: "wipers", label: "Essuie-glaces", icon: Droplets },
  { key: "glass", label: "Vitres / Pare-brise", icon: Square },
  { key: "tools", label: "Outillage / Roue de secours", icon: Wrench },
];

const STATUS_OPTIONS = [
  { value: "good", label: "Bon état", color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300", dot: "bg-emerald-500" },
  { value: "issue", label: "Anomalie", color: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300", dot: "bg-amber-500" },
  { value: "broken", label: "Cassé / HS", color: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300", dot: "bg-red-500" },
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
  onClose: () => void;
  onSaved: () => void;
}

export function InspectionFormDialog({
  reservationId,
  type,
  vehicle,
  clientName,
  defaultMileage,
  onClose,
  onSaved,
}: InspectionFormDialogProps) {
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
      toast.error("Veuillez apposer votre signature");
      return;
    }
    if (mileage < 0) {
      toast.error("Kilométrage invalide");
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
        toast.success(`État des lieux de ${type === "checkout" ? "départ" : "retour"} enregistré`);
        onSaved();
      } else {
        const err = await res.json();
        toast.error(err.error || "Erreur");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[92vh] w-[95vw] sm:w-auto overflow-y-auto scrollbar-thin">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            État des lieux de {type === "checkout" ? "départ" : "retour"}
          </DialogTitle>
          <DialogDescription>
            {vehicle.brand} {vehicle.model} · {vehicle.plate} · Locataire : {clientName}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {/* Relevés principaux */}
          <section className="rounded-lg border border-border p-4">
            <h3 className="mb-3 text-sm font-semibold flex items-center gap-2">
              <Gauge className="h-4 w-4 text-primary" /> Relevés du véhicule
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="mileage" className="flex items-center gap-1.5">
                  <Gauge className="h-3.5 w-3.5" /> Kilométrage relevé (km)
                </Label>
                <Input
                  id="mileage"
                  type="number"
                  value={mileage}
                  onChange={(e) => setMileage(parseInt(e.target.value) || 0)}
                  className="text-lg font-semibold"
                />
                <p className="text-[11px] text-muted-foreground">
                  Kilométrage actuel : {formatNumber(vehicle.mileage)} km
                </p>
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5">
                  <Fuel className="h-3.5 w-3.5" /> Niveau de carburant
                </Label>
                <FuelGauge level={fuelLevel} onChange={setFuelLevel} />
              </div>
            </div>
          </section>

          {/* Checklist */}
          <section className="rounded-lg border border-border p-4">
            <h3 className="mb-3 text-sm font-semibold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-primary" /> État du véhicule
            </h3>
            <div className="space-y-2">
              {CHECKLIST_ITEMS.map((item) => {
                const Icon = item.icon;
                const status = checklist[item.key];
                return (
                  <div key={item.key} className="rounded-md border border-border/60 bg-card/40 p-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex min-w-[180px] items-center gap-2">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">{item.label}</span>
                      </div>
                      <div className="flex gap-1.5">
                        {STATUS_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setChecklist({ ...checklist, [item.key]: opt.value })}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all",
                              status === opt.value
                                ? opt.color + " ring-2 ring-offset-1 ring-primary/20"
                                : "bg-muted text-muted-foreground hover:bg-accent"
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
          <section className="rounded-lg border border-border p-4">
            <h3 className="mb-3 text-sm font-semibold flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-500" /> Dommages constatés ({damages.length})
            </h3>
            {damages.length > 0 && (
              <div className="mb-3 space-y-2">
                {damages.map((d, idx) => (
                  <div key={idx} className="flex items-center gap-3 rounded-md border border-border bg-card/40 p-3">
                    {d.photo ? (
                      <img src={d.photo} alt="" className="h-12 w-12 rounded object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded bg-muted">
                        <Camera className="h-4 w-4 text-muted-foreground" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px]">{d.location}</Badge>
                        <Badge className={cn(
                          "text-[10px]",
                          d.severity === "minor" && "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
                          d.severity === "major" && "bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300",
                          d.severity === "critical" && "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300"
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
                      className="h-7 w-7 text-red-600 hover:bg-red-50"
                      onClick={() => setDamages(damages.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Ajouter un dommage */}
            <div className="rounded-md border border-dashed border-border p-3 space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Ajouter un dommage</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <Input
                  placeholder="Description (ex: rayure portière)"
                  value={newDamage.description}
                  onChange={(e) => setNewDamage({ ...newDamage, description: e.target.value })}
                  className="text-xs h-8"
                />
                <select
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                  value={newDamage.location}
                  onChange={(e) => setNewDamage({ ...newDamage, location: e.target.value })}
                >
                  {LOCATIONS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <select
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs"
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
                  <Plus className="h-3.5 w-3.5" /> Ajouter
                </Button>
              </div>
            </div>
          </section>

          {/* Notes */}
          <section className="space-y-1.5">
            <Label htmlFor="notes">Observations complémentaires</Label>
            <Textarea
              id="notes"
              placeholder="Notes libres sur l'état du véhicule, accessoires manquants, etc."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </section>

          {/* Signature */}
          <section className="rounded-lg border-2 border-dashed border-primary/30 p-4">
            <h3 className="mb-2 text-sm font-semibold flex items-center gap-2">
              <PenLine className="h-4 w-4 text-primary" /> Signature du locataire
            </h3>
            <p className="mb-3 text-xs text-muted-foreground">
              Le locataire reconnait avoir vérifié l'état du véhicule et confirmé les informations ci-dessus.
            </p>
            <SignaturePad onChange={setSignature} />
          </section>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
          <Button type="button" disabled={saving || !signature} onClick={handleSubmit} className="gap-1.5 bg-gradient-primary">
            <Save className="h-3.5 w-3.5" />
            {saving ? "Enregistrement..." : "Valider l'état des lieux"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============ Composant: Jauge de carburant ============
function FuelGauge({ level, onChange }: { level: number; onChange: (l: number) => void }) {
  return (
    <div>
      <div className="flex items-center gap-1">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <button
            key={i}
            type="button"
            onClick={() => onChange(i)}
            className={cn(
              "h-8 flex-1 rounded-sm transition-all",
              i < level ? "bg-primary" : "bg-muted hover:bg-muted/80"
            )}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
        <span>Vide</span>
        <span className="font-semibold text-primary">{level}/8 {level === 8 ? "(Plein)" : level === 0 ? "(Vide)" : ""}</span>
        <span>Plein</span>
      </div>
    </div>
  );
}

// ============ Composant: Canvas signature ============
function SignaturePad({ onChange }: { onChange: (data: string | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSigned, setHasSigned] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Setup hi-DPI
    const ratio = window.devicePixelRatio || 1;
    canvas.width = canvas.offsetWidth * ratio;
    canvas.height = canvas.offsetHeight * ratio;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1f2937";
  }, []);

  const getPos = useCallback((e: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }, []);

  const startDrawing = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsDrawing(true);
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e: React.PointerEvent) => {
    if (!isDrawing) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    if (!hasSigned) setHasSigned(true);
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    // Toujours capturer la signature si on était en train de dessiner
    if (canvasRef.current) {
      onChange(canvasRef.current.toDataURL("image/png"));
      setHasSigned(true);
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSigned(false);
    onChange(null);
  };

  return (
    <div>
      <div className="relative rounded-lg border-2 border-border bg-white">
        <canvas
          ref={canvasRef}
          className="h-32 w-full touch-none cursor-crosshair"
          onPointerDown={startDrawing}
          onPointerMove={draw}
          onPointerUp={stopDrawing}
          onPointerLeave={stopDrawing}
        />
        {!hasSigned && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            ✍️ Signez ici avec la souris ou le doigt
          </p>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <p className="text-[11px] text-muted-foreground">
          {hasSigned ? "✓ Signature enregistrée" : "Aucune signature"}
        </p>
        <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={clear}>
          <Eraser className="h-3.5 w-3.5" /> Effacer
        </Button>
      </div>
    </div>
  );
}

// ============ Composant: Upload photo (base64) ============
function PhotoUploader({ onPhoto, photo }: { onPhoto: (p?: string) => void; photo?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      toast.error("Image trop volumineuse (max 2MB)");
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
          <img src={photo} alt="" className="h-9 w-9 rounded object-cover" />
          <button
            type="button"
            onClick={() => onPhoto(undefined)}
            className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white"
          >
            <X className="h-2.5 w-2.5" />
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
          <Camera className="h-3.5 w-3.5" /> Photo
        </Button>
      )}
    </>
  );
}
