"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { toast } from "@/lib/sonner-util";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FormField,
} from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import {
  MaintenanceTypeChip,
  PaymentMethodBadge,
  PaymentStatusBadge,
  ReservationStatusBadge,
  StatusBadge,
} from "@/components/shared/badges";
import { Amount, CountdownPill, LinkAction } from "@/components/shared/semantic-colors";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { KpiCard } from "@/components/shared/kpi-card";
import { DataRow } from "@/components/shared/data-row";
import {
  Delta,
  ErrorState,
  MetricRow,
  PlateBadge,
  Sparkline,
  StackedBar,
} from "@/components/cockpit/ck-primitives";
import { BrandLock, SidebarItem, type NavItem } from "@/components/cockpit/ck-shell";
import { CommandPalette } from "@/components/cockpit/ck-command";
import { MOTION_DURATIONS_MS } from "@/lib/motion-durations";
import type { SearchIndexEntry } from "@/lib/cockpit/dashboard-types";

/* ============================================================
   PAGE INTERNE — documentation du design system « Le registre ».
   Page autonome : son propre chrome minimal, aucune vue métier,
   aucun appel API, aucune donnée réelle. Toutes les valeurs
   affichées sont des exemples fictifs, étiquetés comme tels.
   À retirer avant la mise en production (même esprit que /demo).
   ============================================================ */

const SECTIONS = [
  { id: "tokens", label: "1 · Tokens" },
  { id: "boutons", label: "2 · Boutons" },
  { id: "formulaires", label: "3 · Formulaires" },
  { id: "badges", label: "4 · Badges & statuts" },
  { id: "cartes", label: "5 · Cartes & tableaux" },
  { id: "fenetres", label: "6 · Fenêtres" },
  { id: "menus", label: "7 · Menus & toasts" },
  { id: "commande", label: "8 · Palette ⌘K" },
  { id: "etats", label: "9 · États & navigation" },
  { id: "icones", label: "10 · Icônes" },
] as const;

/** Exemples fictifs, étiquetés comme tels — jamais de données réelles. */
const DEMO_INDEX: SearchIndexEntry[] = [
  { id: "veh-demo-1", kind: "vehicle", label: "Dacia Logan (exemple)", meta: "Berline · Diesel", plate: "12345-A-6" },
  { id: "veh-demo-2", kind: "vehicle", label: "Peugeot 208 (exemple)", meta: "Citadine · Essence", plate: "24680-B-1" },
  { id: "cli-demo-1", kind: "client", label: "Client exemple", meta: "Particulier · Casablanca" },
  { id: "res-demo-1", kind: "reservation", label: "RES-2026-0001 (exemple)", meta: "Dacia Logan · 3 jours" },
  { id: "inv-demo-1", kind: "invoice", label: "FAC-2026-0001 (exemple)", meta: "32 544 MAD · Payée" },
];

const NEUTRAL_RAMP: Array<[string, string]> = [
  ["50", "#F7F8FA"], ["100", "#F1F3F6"], ["200", "#E5E8ED"], ["300", "#D4D9E1"],
  ["400", "#9AA3B2"], ["500", "#656E7C"], ["600", "#4E5765"], ["700", "#3A4250"],
  ["800", "#262B35"], ["900", "#12151B"],
];
const BRAND_RAMP: Array<[string, string]> = [
  ["50", "#FBF3F4"], ["100", "#F6E3E6"], ["200", "#EBC3C9"], ["300", "#DB98A3"],
  ["400", "#C25F70"], ["500", "#A9374B"], ["600", "#8E1B2B"], ["700", "#7A1624"],
  ["800", "#65121E"], ["900", "#4F0E18"],
];

const FAMILIES = [
  { id: "brand", label: "Marque", soft: "bg-brand-soft", text: "text-brand-text", solid: "bg-brand-solid", line: "border-brand-border", onSolid: "text-on-brand" },
  { id: "danger", label: "Danger", soft: "bg-danger-soft", text: "text-danger", solid: "bg-danger-solid", line: "border-danger-border", onSolid: "text-on-danger" },
  { id: "warning", label: "Avertissement", soft: "bg-warning-soft", text: "text-warning", solid: "bg-warning-solid", line: "border-warning-border", onSolid: "text-on-warning" },
  { id: "success", label: "Succès", soft: "bg-success-soft", text: "text-success", solid: "bg-success-solid", line: "border-success-border", onSolid: "text-on-success" },
  { id: "info", label: "Information", soft: "bg-info-soft", text: "text-info", solid: "bg-info-solid", line: "border-info-border", onSolid: "text-on-info" },
  { id: "reserved", label: "Réservé (violet)", soft: "bg-reserved-soft", text: "text-reserved", solid: "bg-reserved-solid", line: "border-reserved-border", onSolid: "text-on-reserved" },
  { id: "slate", label: "Ardoise", soft: "bg-slate-soft", text: "text-slate", solid: "bg-slate-solid", line: "border-slate-border", onSolid: "text-on-slate" },
  { id: "orange", label: "Orange (31–60 j)", soft: "bg-orange-soft", text: "text-orange", solid: "bg-orange-solid", line: "border-orange-border", onSolid: "text-on-orange" },
  { id: "teal", label: "Sarcelle (administratif)", soft: "bg-teal-soft", text: "text-teal", solid: "bg-teal-solid", line: "border-teal-border", onSolid: "text-on-teal" },
] as const;

const TYPE_SCALE = [
  { role: "micro — libellé de section", px: 12, weight: 600, lh: 1.3, token: "--fs-micro" },
  { role: "meta — métadonnées", px: 12, weight: 500, lh: 1.4, token: "--fs-meta" },
  { role: "body — texte UI courant", px: 14, weight: 400, lh: 1.5, token: "--fs-body" },
  { role: "data-1 — titres de ligne", px: 14, weight: 600, lh: 1.4, token: "--fs-data-1" },
  { role: "data-2 — valeurs de fiche", px: 16, weight: 600, lh: 1.4, token: "--fs-data-2" },
  { role: "amount — montants (tabulaire)", px: 16, weight: 700, lh: 1.2, token: "--fs-amount" },
  { role: "section — titres de section", px: 20, weight: 700, lh: 1.3, token: "--fs-section" },
  { role: "page — titre de page", px: 24, weight: 700, lh: 1.25, token: "--fs-page" },
  { role: "display — KPI dominant", px: 32, weight: 700, lh: 1.1, token: "--fs-display" },
] as const;

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-titre`} className="scroll-mt-24">
      <Card>
        <CardHeader>
          <CardTitle id={`${id}-titre`}>{title}</CardTitle>
          <CardDescription>{intro}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-8">{children}</CardContent>
      </Card>
    </section>
  );
}

function Demo({
  label,
  note,
  children,
}: {
  label: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="ck-micro mb-2">{label}</p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {note ? <p className="mt-2 text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

function Ramp({ title, ramp }: { title: string; ramp: Array<[string, string]> }) {
  return (
    <div>
      <p className="ck-micro mb-2">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {ramp.map(([step, hex]) => (
          <div key={step} className="flex w-16 flex-col overflow-hidden rounded-md border border-line">
            <span className="h-8 w-full" style={{ backgroundColor: hex }} aria-hidden="true" />
            <span dir="ltr" className="bg-surface-card px-1 py-0.5 text-start text-[length:var(--type-label-size)] font-medium text-muted-foreground">
              {step} · {hex}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Tableau de bord", icon: "dashboard" },
  { id: "reservations", label: "Réservations", icon: "reservation", count: 3 },
  { id: "maintenance", label: "Maintenance", icon: "maintenance", count: 1, critical: true },
  { id: "invoices", label: "Factures", icon: "invoice" },
];

const ICON_SAMPLE: AppIconName[] = [
  "dashboard", "fleet", "reservation", "calendar", "clients", "invoice",
  "maintenance", "infraction", "tasrih", "settings", "search", "add",
  "edit", "delete", "save", "refresh", "download", "upload", "print",
  "payment", "cash", "phone", "mail", "location", "security", "warning",
  "success", "danger", "info", "check", "close", "menu", "plate",
];

export default function DesignSystemPage() {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [dir, setDir] = React.useState<"ltr" | "rtl">(() =>
    typeof document !== "undefined" && document.documentElement.dir === "rtl" ? "rtl" : "ltr",
  );
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [selectedRow, setSelectedRow] = React.useState<string | null>("res-demo-2");
  const [activeNav, setActiveNav] = React.useState("reservations");
  const [agreed, setAgreed] = React.useState(false);
  const [notify, setNotify] = React.useState(true);

  const toggleDir = () => {
    const next = dir === "ltr" ? "rtl" : "ltr";
    document.documentElement.dir = next;
    setDir(next);
  };

  const toggleTheme = () => setTheme(resolvedTheme === "vivid" ? "signature" : "vivid");

  return (
    /* Pas de classe `ck` sur ce conteneur : `tokens.css` déclare les
       valeurs claires sur `:root, .ck` — un wrapper `.ck` y figerait les
       tokens ck-* en clair même sous `html.dark` (le cockpit contourne
       cela en posant lui-même la classe `dark` sur sa racine). Ici le
       thème vient de `next-themes` (`html.dark`), les variables ck-*
       sont donc héritées de `:root` / `.dark` et suivent la bascule. */
    <div className="min-h-dvh bg-ck-bg text-ck-text">
      <Toaster />
      <header className="sticky top-0 z-40 border-b border-line bg-surface-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="ck-micro">AHMED RED CARS · Le registre</p>
            <h1 className="ck-h2 truncate">Design system — composants fondation</h1>
          </div>
          <div className="flex items-center gap-2" role="group" aria-label="Bascules d'aperçu">
            <Button variant="outline" size="sm" onClick={toggleTheme} aria-label="Changer d’édition lumineuse" disabled={!mounted}>
              <AppIcon name={mounted && resolvedTheme === "vivid" ? "theme-light" : "theme-dark"} size="sm" />
              {mounted ? (resolvedTheme === "vivid" ? "Vivid premium" : "Signature Light") : "Thème"}
            </Button>
            <Button variant="outline" size="sm" onClick={toggleDir} aria-label="Basculer LTR / RTL" disabled={!mounted}>
              <AppIcon name="language" size="sm" />
              {mounted ? (dir === "rtl" ? "RTL" : "LTR") : "Direction"}
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href="#tokens">Sections</a>
            </Button>
          </div>
        </div>
        <nav aria-label="Sections" className="overflow-x-auto border-t border-line">
          <ul className="mx-auto flex max-w-6xl gap-1 px-4 py-1.5">
            {SECTIONS.map((s) => (
              <li key={s.id} className="shrink-0">
                <a
                  href={`#${s.id}`}
                  className="rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-surface-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
        <Alert variant="destructive">
          <AppIcon name="warning" size="sm" />
          <AlertTitle>Page interne — documentation du design system, à retirer avant la mise en production</AlertTitle>
          <AlertDescription>
            Cette page documente les composants fondation de la refonte premium. Elle ne lit aucune donnée
            réelle : tous les montants, plaques, noms et références affichés sont des exemples fictifs.
            Thème actuel : {mounted ? `${theme ?? "système"} (${resolvedTheme ?? "—"})` : "—"} · Direction : {mounted ? dir.toUpperCase() : "—"} ·
            chaque section est disponible en Signature Light et Vivid premium, en LTR et RTL.
          </AlertDescription>
        </Alert>

        {/* ============ 1 · TOKENS ============ */}
        <Section
          id="tokens"
          title="1 · Tokens"
          intro="Couleurs sémantiques, typographie, surfaces et mouvement des deux éditions lumineuses."
        >
          <Ramp title="Rampe neutre (graphite bleuté, teinte ≈ 260)" ramp={NEUTRAL_RAMP} />
          <Ramp title="Rampe marque — bordeaux #8E1B2B en 600" ramp={BRAND_RAMP} />
          <Demo label="Familles sémantiques — lavis / texte / aplat (Signature et Vivid)" note="Un aplat coloré ne porte jamais de texte blanc supposé : chaque famille expose solid + on-solid. L'ambre porte une encre sombre (#12151B).">
            <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-3">
              {FAMILIES.map((f) => (
                <div key={f.id} className={`flex flex-col gap-1 rounded-lg border p-2 ${f.line} ${f.soft}`}>
                  <span className={`text-sm font-semibold ${f.text}`}>{f.label}</span>
                  <span className="text-xs text-muted-foreground">texte {f.text} sur lavis</span>
                  <span className={`rounded-md px-2 py-1 text-center text-xs font-semibold ${f.onSolid} ${f.solid}`}>
                    Aplat solid — texte on-solid
                  </span>
                </div>
              ))}
            </div>
          </Demo>
          <Demo label="Échelle typographique — Inter, Plus Jakarta Sans et JetBrains Mono">
            <div className="flex w-full flex-col gap-1">
              {TYPE_SCALE.map((t) => (
                <div key={t.role} className="flex flex-wrap items-baseline gap-x-3 border-b border-line/60 pb-1 last:border-b-0">
                  <span style={{ fontSize: `var(${t.token})`, fontWeight: t.weight, lineHeight: t.lh }} className="text-ink">
                    {t.role.includes("amount") ? "32\u202F544 MAD" : t.role.includes("display") ? "32\u202F544 MAD" : "Le registre ne ment pas"}
                  </span>
                  <span dir="ltr" className="text-xs text-muted-foreground">{t.px} px · {t.weight} · lh {t.lh} · {t.token}</span>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Chiffres tabulaires obligatoires (montants, dates, plaques, compteurs). Format montants :
                « 32&#8239;544 MAD » — espaces fines insécables, devise après le nombre. En arabe : interligne +0,1,
                minimum 12 px, chiffres latins toujours LTR.
              </p>
            </div>
          </Demo>
          <Demo label="Rayons — grille 4/8 : 4 · 6 · 8 · 12 · 16 px" note="6 px chips et badges, 8 px champs et boutons, 12 px cartes, 16 px dialogues et feuilles. Un seul rayon par niveau d'imbrication.">
            {[4, 6, 8, 12, 16].map((r) => (
              <span key={r} className="flex h-14 w-20 items-center justify-center border border-line-strong bg-surface-card text-xs font-medium" style={{ borderRadius: r }}>
                {r} px
              </span>
            ))}
          </Demo>
          <Demo label="Élévations — 3 niveaux maximum" note="Niveau 1 : bordure seule. Niveau 2 : survol/élevé. Niveau 3 : overlay. En sombre, les niveaux 1–2 n'ont pas d'ombre : l'élévation se lit par des surfaces plus claires.">
            <span className="rounded-lg border border-line bg-surface-card px-4 py-3 text-xs" style={{ boxShadow: "0 1px 2px rgb(18 21 27 / 0.04)" }}>Niveau 1 — carte au repos</span>
            <span className="rounded-lg border border-line bg-surface-card px-4 py-3 text-xs" style={{ boxShadow: "0 1px 2px rgb(18 21 27 / 0.04), 0 8px 24px -16px rgb(18 21 27 / 0.18)" }}>Niveau 2 — survol / élevé</span>
            <span className="rounded-lg border border-line bg-surface-raised px-4 py-3 text-xs" style={{ boxShadow: "0 12px 32px -8px rgb(18 21 27 / 0.18), 0 2px 6px -2px rgb(18 21 27 / 0.08)" }}>Niveau 3 — overlay / modale</span>
          </Demo>
          <Demo label="Mouvement — 120 / 180 / 250 ms, transform et opacity uniquement" note="Aucune animation sur les actions clavier (⌘K instantané). Sous prefers-reduced-motion, les durées tombent à 0 (module lib/motion-durations.ts).">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span className="rounded-md border border-line bg-surface-card px-2 py-1">rapide — {MOTION_DURATIONS_MS.fast} ms · --dur-1</span>
              <span className="rounded-md border border-line bg-surface-card px-2 py-1">défaut — {MOTION_DURATIONS_MS.base} ms · --dur-2</span>
              <span className="rounded-md border border-line bg-surface-card px-2 py-1">lent — {MOTION_DURATIONS_MS.slow} ms · --dur-3 (plafond)</span>
              <span className="rounded-md border border-brand-border bg-brand-soft px-2 py-1 text-brand-text transition-transform duration-[var(--ck-dur-2)] ease-[var(--ck-ease)] hover:-translate-y-0.5">Survolez-moi (180 ms)</span>
            </div>
          </Demo>
        </Section>

        {/* ============ 2 · BOUTONS ============ */}
        <Section
          id="boutons"
          title="2 · Button"
          intro="Variante brand = unique action principale (aplat brand-solid). Tailles 44 / 40 / 48 px ; 44 px minimum sur mobile. États : défaut, survol, focus-visible (anneau 2 px), actif, désactivé (opacité 45 %), erreur (aria-invalid)."
        >
          <Demo label="Variantes">
            <Button variant="brand">Réserver</Button>
            <Button variant="secondary">Secondaire</Button>
            <Button variant="outline">Contour</Button>
            <Button variant="ghost">Fantôme</Button>
            <Button variant="destructive">Supprimer</Button>
            <Button variant="ink">Encre</Button>
            <Button variant="link">Lien d'action</Button>
          </Demo>
          <Demo label="Tailles — 44 / 40 / 48 px (défaut / sm / lg) + icône 44 px">
            <Button size="sm">Petit · 40 px</Button>
            <Button size="default">Défaut · 44 px</Button>
            <Button size="lg">Grand · 48 px</Button>
            <Button size="icon" aria-label="Ajouter"><AppIcon name="add" size="sm" /></Button>
          </Demo>
          <Demo label="États" note="Le focus-visible se vérifie au clavier (Tab) : anneau 2 px + décalage 2 px. Le bouton désactivé ne reçoit ni clic ni focus.">
            <Button disabled>Désactivé</Button>
            <Button aria-invalid>Erreur (aria-invalid)</Button>
            <Button variant="outline"><AppIcon name="loading" size="sm" className="animate-spin motion-reduce:animate-none" /> Chargement…</Button>
            <Button variant="brand"><AppIcon name="save" size="sm" /> Avec icône</Button>
          </Demo>
        </Section>

        {/* ============ 3 · FORMULAIRES ============ */}
        <Section
          id="formulaires"
          title="3 · Formulaires — Input, Select, Textarea, Checkbox, Switch, Field, InputGroup"
          intro="Hauteur 44 px, anneau de focus marque 2 px, erreur en aria-invalid. Checkbox et Switch : zone de frappe étendue à 44 px, le Label reste le chemin principal."
        >
          <Demo label="Input — défaut, désactivé, erreur">
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ds-input">Nom du client (exemple)</Label>
                <Input id="ds-input" placeholder="Ex. Client exemple" defaultValue="" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ds-input-disabled">Désactivé</Label>
                <Input id="ds-input-disabled" placeholder="Non modifiable" disabled />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ds-input-error">Erreur</Label>
                <Input id="ds-input-error" aria-invalid defaultValue="plaque invalide" />
                <p className="text-xs text-danger">Format attendu : 12345-A-6.</p>
              </div>
            </div>
          </Demo>
          <Demo label="Select & Textarea">
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ds-select">Agence (exemple)</Label>
                <Select defaultValue="casablanca">
                  <SelectTrigger id="ds-select"><SelectValue placeholder="Choisir une agence" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="casablanca">Casablanca</SelectItem>
                    <SelectItem value="rabat">Rabat</SelectItem>
                    <SelectItem value="sale">Salé</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ds-textarea">Note (exemple)</Label>
                <Textarea id="ds-textarea" placeholder="Remarque pour le dossier…" rows={2} />
              </div>
            </div>
          </Demo>
          <Demo label="Checkbox & Switch — zone de frappe 44 px">
            <div className="flex items-center gap-2">
              <Checkbox id="ds-check" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} />
              <Label htmlFor="ds-check">J'ai relu le dossier (exemple)</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="ds-switch" checked={notify} onCheckedChange={setNotify} />
              <Label htmlFor="ds-switch">Notifications (exemple)</Label>
            </div>
            <div className="flex items-center gap-2 opacity-45">
              <Checkbox id="ds-check-disabled" disabled />
              <Label htmlFor="ds-check-disabled">Désactivé</Label>
            </div>
          </Demo>
          <Demo label="Field / FieldGroup / InputGroup — avec erreur et aide" note="FormField est l'alias métier de Field. L'aide reste lisible, l'erreur porte role=alert.">
            <FieldGroup className="w-full max-w-md">
              <Field>
                <FieldLabel htmlFor="ds-field-montant">Montant (exemple fictif)</FieldLabel>
                <InputGroup>
                  <InputGroupInput id="ds-field-montant" defaultValue="32 544" inputMode="numeric" />
                  <InputGroupAddon align="inline-end">
                    <InputGroupText>MAD</InputGroupText>
                  </InputGroupAddon>
                </InputGroup>
                <FieldDescription>Montant TTC, TVA 20 % incluse.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="ds-field-plaque">Plaque (exemple)</FieldLabel>
                <InputGroup>
                  <InputGroupAddon>
                    <AppIcon name="plate" size="sm" />
                  </InputGroupAddon>
                  <InputGroupInput id="ds-field-plaque" aria-invalid defaultValue="12-345" />
                  <InputGroupButton aria-label="Effacer la plaque" onClick={() => toast.info("Exemple", { description: "Aucune donnée réelle effacée." })}>
                    <AppIcon name="erase" size="sm" />
                  </InputGroupButton>
                </InputGroup>
                <FieldError errors={[{ message: "Format attendu : 12345-A-6." }]} />
              </Field>
              <FormField>
                <FieldLabel htmlFor="ds-field-alias">Alias FormField (même composant)</FieldLabel>
                <Input id="ds-field-alias" placeholder="Alias vérifié" />
              </FormField>
            </FieldGroup>
          </Demo>
        </Section>

        {/* ============ 4 · BADGES ============ */}
        <Section
          id="badges"
          title="4 · Badge, StatusBadge & PlateBadge"
          intro="Un seul mapping statut → couleur (PR #605) : jamais la couleur seule, toujours pastille + texte. Plaque marocaine découpée en 3 cellules, toujours LTR, en mono."
        >
          <Demo label="Badge (ui) — variantes">
            <Badge>Par défaut</Badge>
            <Badge variant="brand">Marque</Badge>
            <Badge variant="secondary">Secondaire</Badge>
            <Badge variant="outline">Contour</Badge>
            <Badge variant="success">Succès</Badge>
            <Badge variant="warning">Avertissement</Badge>
            <Badge variant="info">Information</Badge>
            <Badge variant="destructive">Danger</Badge>
          </Demo>
          <Demo label="StatusBadge — tous les tons">
            <StatusBadge tone="success" label="Confirmée" />
            <StatusBadge tone="info" label="En cours" />
            <StatusBadge tone="warning" label="En attente" />
            <StatusBadge tone="danger" label="Impayée" />
            <StatusBadge tone="neutral" label="Terminée" />
            <StatusBadge tone="violet" label="Réservée" />
            <StatusBadge tone="admin" label="Obligation légale" />
            <StatusBadge tone="brand" label="Marque" />
          </Demo>
          <Demo label="Réservation — un seul mapping (6 statuts)">
            <ReservationStatusBadge status="pending" />
            <ReservationStatusBadge status="confirmed" />
            <ReservationStatusBadge status="active" />
            <ReservationStatusBadge status="completed" />
            <ReservationStatusBadge status="cancelled" />
            <ReservationStatusBadge status="no_show" />
          </Demo>
          <Demo label="Paiement & mode de règlement">
            <PaymentStatusBadge status="unpaid" />
            <PaymentStatusBadge status="partial" />
            <PaymentStatusBadge status="paid" />
            <PaymentMethodBadge method="cash" />
            <PaymentMethodBadge method="card" />
            <PaymentMethodBadge method="bank_transfer" />
          </Demo>
          <Demo label="Maintenance — types & statuts (in_progress est bleu, comme « En cours »)">
            <MaintenanceTypeChip type="oil_change" />
            <MaintenanceTypeChip type="tires" />
            <MaintenanceTypeChip type="technical_inspection" />
            <MaintenanceTypeChip type="insurance_renewal" />
            <StatusBadge tone="warning" label="Planifiée" />
            <StatusBadge tone="info" label="En cours" />
            <StatusBadge tone="success" label="Terminée" />
          </Demo>
          <Demo label="Véhicule — statuts">
            <StatusBadge tone="success" label="Disponible" />
            <StatusBadge tone="info" label="Loué" />
            <StatusBadge tone="warning" label="En maintenance" />
            <StatusBadge tone="violet" label="Réservé" />
            <StatusBadge tone="neutral" label="Immobilisé" />
          </Demo>
          <Demo label="PlateBadge — numéro | lettre | préfecture (exemples fictifs)">
            <PlateBadge plate="12345-A-6" />
            <PlateBadge plate="24680-B-1" compact />
            <PlateBadge plate="13579-C-9" />
          </Demo>
          <Demo label="Montants & compte à rebours">
            <Amount value="32 544 MAD" size="lg" />
            <Amount variant="positive">+12 400 MAD</Amount>
            <Amount variant="negative">−3 200 MAD</Amount>
            <Amount variant="muted">0 MAD</Amount>
            <CountdownPill state="upcoming">Retour dans 3 j</CountdownPill>
            <CountdownPill state="soon">Retour dans 12 h</CountdownPill>
            <CountdownPill state="late">En retard de 2 j</CountdownPill>
            <LinkAction onClick={() => toast.info("Exemple", { description: "Lien d'action, sans navigation." })}>Voir le dossier</LinkAction>
          </Demo>
        </Section>

        {/* ============ 5 · CARTES & TABLEAUX ============ */}
        <Section
          id="cartes"
          title="5 · Card, KpiCard, DeltaChip, Table & DataRow"
          intro="Une seule donnée domine par carte ; le contexte (période / comparaison) est obligatoire sur un KPI. Les lignes de tableau sont activables au clavier (Entrée / Espace), jamais au survol seul."
        >
          <Demo label="Card — une carte, pas de carte dans une carte">
            <Card className="w-full max-w-md">
              <CardHeader>
                <CardTitle>Fiche véhicule (exemple fictif)</CardTitle>
                <CardDescription>Dacia Logan · Diesel · 2023</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <div className="flex items-center justify-between"><span className="text-muted-foreground">Plaque</span><PlateBadge plate="12345-A-6" compact /></div>
                <div className="flex items-center justify-between"><span className="text-muted-foreground">Statut</span><StatusBadge tone="success" label="Disponible" /></div>
                <div className="flex items-center justify-between"><span className="text-muted-foreground">Tarif</span><Amount value="300 MAD" /></div>
              </CardContent>
            </Card>
          </Demo>
          <Demo label="KpiCard — contexte obligatoire, valeur dominante 30 px tabulaire">
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
              <KpiCard label="Chiffre d'affaires (exemple)" value="32 544 MAD" context="vs mois précédent" delta={8} spark={[12, 18, 15, 22, 20, 28, 26, 32]} icon="cash" tone="success" />
              <KpiCard label="Réservations (exemple)" value="19" context="sur 7 jours" delta={-3} deltaInvert={false} segments={[
                { id: "active", label: "En cours", count: 6, style: { background: "var(--ck-info)" } },
                { id: "confirmed", label: "Confirmées", count: 10, style: { background: "var(--ck-reserved-500)" } },
                { id: "pending", label: "En attente", count: 3, style: { background: "var(--ck-warning-500)" } },
              ]} icon="reservation" tone="info" />
              <KpiCard label="Chargement (exemple)" value="—" context="données fictives" loading />
            </div>
          </Demo>
          <Demo label="DeltaChip — la flèche double le sens, jamais la couleur seule">
            <Delta value={8} />
            <Delta value={-3} />
            <Delta value={0} />
            <Delta value={null} />
            <Delta value={-12} invert />
            <span className="text-xs text-muted-foreground">+8 % · −3 % · ±0 % · — · −12 % (inversé : favorable)</span>
          </Demo>
          <Demo label="Table + DataRow — cliquable clavier, sélection (exemples fictifs)">
            <div className="w-full overflow-x-auto rounded-lg border border-line">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Référence</TableHead>
                    <TableHead>Véhicule</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead className="text-end">Montant</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <DataRow onSelect={() => setSelectedRow("res-demo-1")} selected={selectedRow === "res-demo-1"}>
                    <TableCell className="font-medium">RES-2026-0001</TableCell>
                    <TableCell>Dacia Logan</TableCell>
                    <TableCell><ReservationStatusBadge status="active" /></TableCell>
                    <TableCell className="text-end tabular-nums">32 544 MAD</TableCell>
                  </DataRow>
                  <DataRow onSelect={() => setSelectedRow("res-demo-2")} selected={selectedRow === "res-demo-2"}>
                    <TableCell className="font-medium">RES-2026-0002</TableCell>
                    <TableCell>Peugeot 208</TableCell>
                    <TableCell><ReservationStatusBadge status="pending" /></TableCell>
                    <TableCell className="text-end tabular-nums">9 600 MAD</TableCell>
                  </DataRow>
                  <DataRow disabled>
                    <TableCell className="font-medium">RES-2026-0003</TableCell>
                    <TableCell>Hyundai Tucson</TableCell>
                    <TableCell><ReservationStatusBadge status="cancelled" /></TableCell>
                    <TableCell className="text-end tabular-nums">—</TableCell>
                  </DataRow>
                </TableBody>
              </Table>
            </div>
            <p className="w-full text-xs text-muted-foreground">Ligne sélectionnée : {selectedRow ?? "aucune"} (exemple). Tabulez jusqu'à une ligne puis Entrée pour la sélectionner.</p>
          </Demo>
          <Demo label="Sparkline & StackedBar & MetricRow">
            <div className="flex w-full flex-col gap-3">
              <div className="flex items-center gap-3">
                <Sparkline points={[4, 7, 5, 9, 8, 12, 11, 14]} tone="success" />
                <Sparkline points={[14, 11, 12, 8, 9, 5, 6, 3]} tone="danger" />
                <span className="text-xs text-muted-foreground">Tendances (12 points max, sans axes ni grille)</span>
              </div>
              <StackedBar segments={[
                { id: "a", label: "Loués", count: 6, style: { background: "var(--ck-info)" } },
                { id: "b", label: "Disponibles", count: 4, style: { background: "var(--ck-success)" } },
                { id: "c", label: "Maintenance", count: 1, style: { background: "var(--ck-warning-500)" } },
              ]} />
              <div className="max-w-sm">
                <MetricRow label="Loués (exemple)" value="6" tone="info" />
                <MetricRow label="Disponibles (exemple)" value="4" tone="success" />
              </div>
            </div>
          </Demo>
        </Section>

        {/* ============ 6 · FENÊTRES ============ */}
        <Section
          id="fenetres"
          title="6 · Tabs, Dialog, Drawer / Sheet, AlertDialog"
          intro="Fermeture en logique RTL (end-4), cible 40 px desktop / 44 px mobile. AlertDialog remplace window.confirm() pour les actions définitives."
        >
          <Demo label="Tabs">
            <Tabs defaultValue="apercu" className="w-full max-w-lg">
              <TabsList>
                <TabsTrigger value="apercu">Aperçu</TabsTrigger>
                <TabsTrigger value="details">Détails</TabsTrigger>
                <TabsTrigger value="historique">Historique</TabsTrigger>
              </TabsList>
              <TabsContent value="apercu" className="pt-3 text-sm">Contenu de l'onglet « Aperçu » (exemple).</TabsContent>
              <TabsContent value="details" className="pt-3 text-sm">Contenu de l'onglet « Détails » (exemple).</TabsContent>
              <TabsContent value="historique" className="pt-3 text-sm">Contenu de l'onglet « Historique » (exemple).</TabsContent>
            </Tabs>
          </Demo>
          <Demo label="Dialog & Sheet & Drawer" note="Le dialogue piège le focus et le restitue à la fermeture ; Échap ferme.">
            <Dialog>
              <DialogTrigger asChild><Button variant="outline">Ouvrir le dialogue</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Dossier (exemple fictif)</DialogTitle>
                  <DialogDescription>Les actions de ce dialogue ne modifient aucune donnée réelle.</DialogDescription>
                </DialogHeader>
                <p className="text-sm">Contenu du dialogue — plaque <PlateBadge plate="12345-A-6" compact />.</p>
                <DialogFooter>
                  <Button variant="outline" onClick={() => toast.info("Exemple", { description: "Dialogue fermé sans action." })}>Fermer</Button>
                  <Button>Confirmer</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Sheet>
              <SheetTrigger asChild><Button variant="outline">Ouvrir la feuille (Sheet)</Button></SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>Filtres (exemple)</SheetTitle>
                  <SheetDescription>Feuille latérale — même usage que le filtre des vues.</SheetDescription>
                </SheetHeader>
                <p className="pt-4 text-sm">Contenu de la feuille.</p>
              </SheetContent>
            </Sheet>
            <Drawer>
              <DrawerTrigger asChild><Button variant="outline">Ouvrir le tiroir (Drawer)</Button></DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Actions (exemple)</DrawerTitle>
                  <DrawerDescription>Tiroir inférieur, pensé mobile.</DrawerDescription>
                </DrawerHeader>
                <div className="flex gap-2 p-4 pt-0">
                  <Button variant="outline" onClick={() => toast.info("Exemple", { description: "Action du tiroir." })}>Action</Button>
                </div>
              </DrawerContent>
            </Drawer>
          </Demo>
          <Demo label="AlertDialog — remplace window.confirm()" note="L'action destructive est réservée aux confirmations définitives ; l'annulation reste l'issue sûre.">
            <AlertDialog>
              <AlertDialogTrigger asChild><Button variant="destructive">Supprimer le dossier (exemple)</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Supprimer ce dossier ?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Exemple fictif : aucune donnée n'est supprimée. En production, cette action est définitive
                    et ne peut pas être annulée.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  <AlertDialogAction onClick={() => toast.info("Exemple", { description: "Suppression simulée — rien n'a été effacé." })}>Supprimer</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </Demo>
        </Section>

        {/* ============ 7 · MENUS & TOASTS ============ */}
        <Section
          id="menus"
          title="7 · Toast Sonner, Tooltip, DropdownMenu, Popover"
          intro="Sonner est le seul système de toast (le toast maison a disparu en phase 3). Les menus s'ouvrent au clavier comme à la souris."
        >
          <Demo label="Toast Sonner — boutons de démonstration (aucune donnée réelle)">
            <Button variant="outline" onClick={() => toast.success("Exemple enregistré", { description: "Toast de succès — données fictives." })}>Succès</Button>
            <Button variant="outline" onClick={() => toast.error("Exemple d'erreur", { description: "Toast d'erreur — rien n'a échoué." })}>Erreur</Button>
            <Button variant="outline" onClick={() => toast.info("Exemple d'information", { description: "Toast informatif." })}>Information</Button>
          </Demo>
          <Demo label="Tooltip">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild><Button variant="outline">Survolez-moi</Button></TooltipTrigger>
                <TooltipContent>Infobulle — explication courte (exemple).</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label="Aide"><AppIcon name="help" size="sm" /></Button></TooltipTrigger>
                <TooltipContent>Icône seule, libellé porté par l'infobulle.</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </Demo>
          <Demo label="DropdownMenu">
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline">Actions <AppIcon name="chevron-down" size="sm" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuLabel>Dossier (exemple)</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => toast.info("Exemple", { description: "Action « Modifier »." })}>Modifier</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => toast.info("Exemple", { description: "Action « Dupliquer »." })}>Dupliquer</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => toast.info("Exemple", { description: "Action « Archiver »." })}>Archiver</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </Demo>
          <Demo label="Popover">
            <Popover>
              <PopoverTrigger asChild><Button variant="outline">Détails rapides</Button></PopoverTrigger>
              <PopoverContent className="w-64">
                <p className="text-sm font-medium">Dacia Logan (exemple fictif)</p>
                <p className="mt-1 text-xs text-muted-foreground">Plaque 12345-A-6 · Diesel · disponible. Le popover sert les détails rapides, pas les formulaires.</p>
              </PopoverContent>
            </Popover>
          </Demo>
        </Section>

        {/* ============ 8 · PALETTE ============ */}
        <Section
          id="commande"
          title="8 · CommandPalette ⌘K"
          intro="Palette canonique (ck-command.tsx) : trois états (requête vide / résultats / aucun résultat), navigation clavier ↑ ↓ ⏎ Échap, focus piégé et restitué. Branchée sur un index — ici, quelques items statiques de démonstration, jamais de données réelles."
        >
          <Demo label="Déclencheur" note="Tapez « 34567 », « client » ou « fac » pour filtrer l'index de démonstration. Échap ferme, Entrée choisit.">
            <Button variant="outline" onClick={() => setPaletteOpen(true)}>
              <AppIcon name="search" size="sm" /> Rechercher…
              <kbd className="rounded border border-line bg-surface-card px-1.5 py-0.5 text-[length:var(--type-label-size)] font-medium text-muted-foreground">⌘K</kbd>
            </Button>
            <span className="text-xs text-muted-foreground">Index de démonstration : {DEMO_INDEX.length} entrées fictives (2 véhicules, 1 client, 1 réservation, 1 facture).</span>
          </Demo>
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            index={DEMO_INDEX}
            lang="fr"
            onSelect={(entry) => toast.info("Exemple sélectionné", { description: `${entry.label} — démonstration, aucune navigation réelle.` })}
            placeholder="Rechercher un véhicule, un client, une réservation…"
            emptyLabel="Aucun résultat (exemple)"
            quickActions={[
              { id: "qa-new", label: "Nouvelle réservation (exemple)", icon: "add", onSelect: () => toast.info("Exemple", { description: "Action rapide de démonstration." }) },
              { id: "qa-fleet", label: "Voir la flotte (exemple)", icon: "fleet", onSelect: () => toast.info("Exemple", { description: "Action rapide de démonstration." }) },
            ]}
          />
        </Section>

        {/* ============ 9 · ÉTATS & NAVIGATION ============ */}
        <Section
          id="etats"
          title="9 · Skeleton, EmptyState, ErrorState, PageHeader, SidebarItem / NavBadge"
          intro="Même géométrie pour l'état vide et l'état d'erreur (ton danger, une action). La navigation porte un seul type de badge : la pastille numérique."
        >
          <Demo label="Skeleton — fond creusé, pulsation 1,6 s (pas de shimmer)">
            <div className="flex w-full max-w-md flex-col gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </Demo>
          <Demo label="EmptyState & ErrorState">
            <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-2">
              <EmptyState
                icon="reservation"
                title="Aucune réservation (exemple)"
                description="Aucun dossier ne correspond aux filtres. Modifiez les filtres ou créez un dossier."
                action={<Button size="sm">Nouvelle réservation (exemple)</Button>}
              />
              <ErrorState
                title="Chargement impossible (exemple)"
                hint="La démonstration simule une erreur : vérifiez la connexion puis réessayez."
                onRetry={() => toast.info("Exemple", { description: "Nouvelle tentative simulée." })}
              />
            </div>
          </Demo>
          <Demo label="PageHeader — h1 (page) et h2 (section)">
            <div className="flex w-full flex-col gap-4 rounded-lg border border-line bg-surface-card p-4">
              <PageHeader title="Réservations" description="Exemple de titre de page (h1) avec action." actions={<Button size="sm">Nouvelle réservation</Button>} />
              <PageHeader level="h2" title="En cours" hint="Exemple de titre de section (h2)." action={<Button variant="outline" size="sm">Tout voir</Button>} />
            </div>
          </Demo>
          <Demo label="SidebarItem & NavBadge — coque cockpit (232 / 64 px)" note="État actif sobre : fond creusé + repère vertical 2 px, jamais un bloc rouge. Le badge n'apparaît que s'il y a quelque chose à traiter ; critique = retard ou impayé.">
            <div className="flex w-full max-w-xs flex-col gap-1 rounded-lg border border-line bg-surface-card p-2">
              <BrandLock collapsed={false} subtitle="Aperçu de conception" />
              <ul className="mt-2 flex flex-col gap-0.5">
                {NAV_ITEMS.map((item) => (
                  <SidebarItem key={item.id} item={item} active={activeNav === item.id} collapsed={false} onSelect={() => setActiveNav(item.id)} />
                ))}
              </ul>
            </div>
          </Demo>
        </Section>

        {/* ============ 10 · ICÔNES ============ */}
        <Section
          id="icones"
          title="10 · Icônes AppIcon — registre, trait unique 1,75 px"
          intro="Une seule famille (lucide), référencée par nom sémantique, jamais d'emoji comme icône. Tailles 14 / 16 / 20 / 24 px. Les directionnelles (chevrons, flèches) se retournent en RTL ; les autres, jamais."
        >
          <Demo label="Tailles — sm 16 · md 20 · lg 24 · xl 32">
            <span className="flex items-center gap-2"><AppIcon name="reservation" size="sm" /> sm</span>
            <span className="flex items-center gap-2"><AppIcon name="reservation" size="md" /> md</span>
            <span className="flex items-center gap-2"><AppIcon name="reservation" size="lg" /> lg</span>
            <span className="flex items-center gap-2"><AppIcon name="reservation" size="xl" /> xl</span>
          </Demo>
          <Demo label="Directionnelles — retournées en RTL (basculez en RTL pour vérifier)">
            <span className="flex items-center gap-2 rounded-md border border-line px-2 py-1 text-sm"><AppIcon name="chevron-right" size="sm" /> chevron-right</span>
            <span className="flex items-center gap-2 rounded-md border border-line px-2 py-1 text-sm"><AppIcon name="chevron-left" size="sm" /> chevron-left</span>
            <span className="flex items-center gap-2 rounded-md border border-line px-2 py-1 text-sm"><AppIcon name="arrow-right" size="sm" /> arrow-right</span>
            <span className="flex items-center gap-2 rounded-md border border-line px-2 py-1 text-sm"><AppIcon name="arrow-left" size="sm" /> arrow-left</span>
            <span className="flex items-center gap-2 rounded-md border border-line px-2 py-1 text-sm"><AppIcon name="arrow-up-right" size="sm" /> arrow-up-right</span>
            <span className="flex items-center gap-2 rounded-md border border-line px-2 py-1 text-sm"><AppIcon name="arrow-down-right" size="sm" /> arrow-down-right</span>
            <span className="flex items-center gap-2 rounded-md border border-line px-2 py-1 text-sm"><AppIcon name="settings" size="sm" /> settings — non retournée</span>
          </Demo>
          <Demo label="Registre — extrait (noms sémantiques)">
            <div className="grid w-full grid-cols-3 gap-2 sm:grid-cols-6">
              {ICON_SAMPLE.map((name) => (
                <span key={name} className="flex flex-col items-center gap-1 rounded-md border border-line bg-surface-card px-1 py-2 text-center">
                  <AppIcon name={name} size="md" />
                  <span className="w-full truncate text-[length:var(--type-label-size)] text-muted-foreground">{name}</span>
                </span>
              ))}
            </div>
          </Demo>
        </Section>

        <p className="pb-4 text-center text-xs text-muted-foreground">
          Page interne — documentation du design system, à retirer avant la mise en production.
          Tous les chiffres, plaques, noms et références sont des exemples fictifs.
        </p>
      </main>
    </div>
  );
}
