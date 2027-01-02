"use client";

import "./clients-mobile.css";
import { ArrowDownUp, Phone } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ClientDocumentScan } from "@/components/views/client-document-scan";
import { ClientTasrihProfileFields } from "@/components/views/client-tasrih-profile-fields";
import { TasrihDocumentsSection } from "@/components/views/tasrih-documents-section";
import { ClientDocumentNoTextError, ClientDocumentReaderTimeoutError, ClientDocumentReaderUnavailableError, readClientDocument, type ClientScanKind } from "@/lib/tasrih/client-document-ocr";
import { canTasrihDocument, detectRealFileType } from "@/lib/tasrih/documents";
import { uploadTasrihDocument } from "@/lib/tasrih/upload-document";
import { createClientPhotoAttachment, type ClientPhotoPair, type ClientPhotoSide } from "@/lib/tasrih/client-photo-attachment";
import { DocumentVisionError, readClientDocumentWithVision } from "@/lib/tasrih/client-document-vision-browser";
import type { ClientTasrihProfile } from "@/lib/tasrih/client-profile";
import { DetailOverview } from "@/components/shared/detail-overview";

import { WorkspaceCommandBar, WorkspaceMetricStrip, WorkspacePageHeader, WorkspaceSearch } from "@/components/shared/workspace-register";
import { useI18n , localizeApiError } from "@/lib/i18n";

import { useState, useEffect, useCallback, useRef } from "react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { useIsMobile } from "@/hooks/use-mobile";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormSection, FormNav } from "@/components/ui/form-section";
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatDate, formatMAD } from "@/lib/format";
import { CLIENT_KYC_STATUS, RESERVATION_STATUS } from "@/lib/constants";
import { ReservationStatusBadge, StatusBadge } from "@/components/shared/badges";
import type { StatusTone } from "@/components/shared/icon-tile";
import { Skeleton } from "@/components/ui/skeleton";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";
import { avatarTintClass } from "@/components/shared/icon-tile";
import { toast } from "@/lib/sonner-util";
// Réutilisation stricte du module Infractions existant (aucune logique nouvelle).
import {
  INFRACTION_STATUS_LABELS,
  INFRACTION_STATUS_COLORS,
  INFRACTION_TYPE_LABELS,
  vehicleLabel,
  type InfractionStatus,
  type InfractionType,
} from "@/lib/infractions";
import { InfractionDetailDialog } from "@/components/views/infraction-detail-dialog";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import { PageShell } from "@/components/ui/PageShell";
import { useNavigationReady } from "@/components/shared/navigation-readiness";
import { SectionResults, SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";

/** Infraction telle que renvoyée par l'API existante `/api/infractions`. */
interface ClientInfraction {
  id: string;
  reference: string;
  status: string;
  type: string;
  offenseDate: string;
  amount: number;
  amountPaid: number;
  driverClientId?: string | null;
  vehicle?: { id: string; brand: string; model: string; plate: string } | null;
  reservation?: { id: string; reference: string } | null;
}

interface Client extends ClientTasrihProfile {
  id: string;
  type: string;
  firstName: string;
  lastName: string;
  companyName?: string | null;
  cin?: string | null;
  passportNumber?: string | null;
  licenseNumber?: string | null;
  licenseIssueDate?: Date | string | null;
  licenseExpiryDate?: Date | string | null;
  licenseCountry?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  nationality?: string | null;
  kycStatus: string;
  blacklisted: boolean;
  blacklistReason?: string | null;
  notes?: string | null;
  createdAt: string;
  _count?: { reservations: number };
  reservations?: any[];
  infractions?: ClientInfraction[];
}

export function ClientsView({ focusClientId, initialSearch }: { focusClientId?: string | null; initialSearch?: { query: string; nonce: number } } = {}) {
  const { t: trUi, lang } = useI18n();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  useNavigationReady(!loading);
  // Pré-rempli par la recherche globale de l'en-tête (client choisi).
  const [search, setSearch] = useInitialSearch(initialSearch);
  const [selected, setSelected] = useState<Client | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  // Restitution du focus (a11y) : le formulaire est démonté à la fermeture,
  // Radix ne peut donc pas restituer le focus tout seul — on mémorise le
  // déclencheur à l'ouverture et on y revient.
  const formTriggerRef = useRef<HTMLElement | null>(null);
  const captureFormTrigger = () => { formTriggerRef.current = document.activeElement as HTMLElement | null; };
  const closeForm = () => { setShowForm(false); requestAnimationFrame(() => formTriggerRef.current?.focus()); };
  // Rôle utilisateur — requis par le dossier d'infraction existant (lecture seule ici).
  const [role, setRole] = useState<string>("");

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          if (data?.user) setRole(data.user.role);
        }
      } catch {}
    })();
  }, []);

  const latestRequest = useRef(0);
  const loadData = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
    const params = new URLSearchParams();
    if (search) params.set("search", search);

    try {
      const res = await fetch(`/api/clients?${params.toString()}`);
      if (!res.ok) throw new Error("Chargement indisponible");
      const data = await res.json();
      if (request === latestRequest.current) setClients(data);
    } catch {
      if (request !== latestRequest.current) return;
      setLoadError(true); } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [search]);

  const firstLoad = useRef(true);
  useEffect(() => {
    if (firstLoad.current) { firstLoad.current = false; loadData(); return; }
    const t = setTimeout(loadData, 250);
    return () => clearTimeout(t);
  }, [loadData]);

  // Infractions déjà liées au client (relation existante `driverClientId`,
  // via l'API existante du module Infractions — aucun nouvel endpoint).
  const loadClientInfractions = useCallback(async (clientId: string): Promise<ClientInfraction[]> => {
    try {
      const res = await fetch(
        `/api/infractions?driverId=${clientId}&sort=offenseDate&dir=desc&pageSize=50`
      );
      if (!res.ok) return [];
      const data = await res.json();
      return (data?.items || []) as ClientInfraction[];
    } catch {
      return [];
    }
  }, []);

  const handleView = async (client: Client) => {
    // Charger les réservations du client
    const [res, infractions] = await Promise.all([
      fetch(`/api/reservations?clientId=${client.id}`),
      loadClientInfractions(client.id),
    ]);
    if (res.ok) {
      const reservations = await res.json();
      setSelected({ ...client, reservations, infractions });
    } else {
      setSelected({ ...client, infractions });
    }
  };

  // Lien profond « /?tab=clients&client=<id> » : ouvre directement la fiche
  // demandée (utilisé depuis la déclaration préalable pour corriger une
  // donnée client). Lecture seule : aucune modification automatique.
  const deepLinkOpened = useRef(false);
  useEffect(() => {
    if (!focusClientId || deepLinkOpened.current) return;
    deepLinkOpened.current = true;
    (async () => {
      try {
        const res = await fetch(`/api/clients/${focusClientId}`, { credentials: "include" });
        if (!res.ok) return;
        await handleView((await res.json()) as Client);
      } catch {
        /* fiche indisponible : la liste reste affichée */
      }
    })();
  }, [focusClientId]);

  const refreshClientInfractions = useCallback(
    async (clientId: string) => {
      const infractions = await loadClientInfractions(clientId);
      setSelected((prev) => (prev && prev.id === clientId ? { ...prev, infractions } : prev));
    },
    [loadClientInfractions]
  );

  const handleDelete = async (id: string) => {
    if (!confirm(trUi("clients.confirm_delete"))) return;
    try {
      let res = await fetch(`/api/clients/${id}`, { method: "DELETE" });
      let error = res.ok ? null : await res.json().catch(() => null);
      if (res.status === 409 && error?.code === "LINKED_RECORDS") {
        const warning = localizeApiError(error.error, lang) || trUi("clients.confirm_delete");
        if (!confirm(warning)) return;
        res = await fetch(`/api/clients/${id}?force=1`, { method: "DELETE" });
        error = res.ok ? null : await res.json().catch(() => null);
      }
      if (!res.ok) {
        toast.error(localizeApiError(error?.error, lang) || trUi("message.erreur_lors_de_la_suppression"));
        return;
      }
      toast.success(trUi("clients.deleted"));
      setSelected(null);
      void loadData();
    } catch {
      toast.error(trUi("message.erreur_lors_de_la_suppression"));
    }
  };

  const clientCount = trUi(clients.length === 1 ? "clients.count_one" : "clients.count_many").replace("{count}", String(clients.length));
  const handleAddClient = () => { captureFormTrigger(); setEditing(null); setShowForm(true); };
  const headerActions = (
    <Button onClick={handleAddClient} variant="brand" aria-label={trUi("ui.ajouter_un_client")}>
      <AppIcon name="add" size="sm" />
      <span className="lg:hidden">{trUi("workspace.new_client")}</span><span className="hidden lg:inline">{trUi("ui.ajouter_un_client")}</span>
    </Button>
  );

  const [selection, setSelection] = useState({ key: "all", nonce: initialSearch?.nonce });
  // A new command-palette result must be visible even after filtering the directory.
  const segment = selection.nonce === initialSearch?.nonce ? selection.key : "all";
  const setSegment = (key: string) => setSelection({key, nonce: initialSearch?.nonce});
  const segments = [
    { key: "all", label: trUi("clients.all"), matches: (_client: Client) => true },
    ...Object.entries(CLIENT_KYC_STATUS).map(([key]) => ({
      key, label: trUi("clients.kyc_label").replace("{status}", trUi(`clients.kyc.${key}`)), matches: (client: Client) => client.kycStatus === key,
    })),
    { key: "blacklisted", label: trUi("workspace.blacklist"), matches: (client: Client) => client.blacklisted },
  ];
  const [directoryOrder, setDirectoryOrder] = useState("default");
  const displayed = clients.filter(segments.find(item => item.key === segment)!.matches);

  if (directoryOrder === "rentals") displayed.sort((a, b) => (b._count?.reservations ?? 0) - (a._count?.reservations ?? 0));
  if (directoryOrder === "name") displayed.sort((a, b) => (a.companyName || a.lastName).localeCompare(b.companyName || b.lastName, "fr"));

  const verifiedCount = clients.filter(client => client.kycStatus === "verified").length;
  const rejectedCount = clients.filter(client => client.kycStatus === "rejected").length;
  const directoryReady = !loading && !loadError;
  const orderOptions = [
    { value: "default", label: trUi("ui.ordre_initial") },
    { value: "rentals", label: trUi("ui.plus_de_locations") },
    { value: "name", label: trUi("ui.nom_de_a_a_z") },
  ];

  return (
    <PageShell className="workspace-register clients-workspace" header={<WorkspacePageHeader className="clients-desktop-header" title={trUi("search.group.clients")}
      category={trUi("workspace.category.clients")} count={!loading && !loadError ? clientCount : undefined} actions={headerActions} />}>
      <div className="clients-mobile-header">
        <div><h1>{trUi("search.group.clients")}</h1>{directoryReady && <p>{clientCount}</p>}</div>
        {headerActions}
      </div>
      {directoryReady && clients.length > 0 && <div className="clients-mobile-progress">
        <div className="clients-mobile-track" aria-hidden="true">
          {verifiedCount > 0 && <span style={{ flexGrow: verifiedCount }} data-verified />}
          {verifiedCount < clients.length && <span style={{ flexGrow: clients.length - verifiedCount }} />}
        </div>
        <p>{lang === "ar" ? `${verifiedCount} تم التحقق منهم من أصل ${clients.length}` : `${verifiedCount} vérifié${verifiedCount === 1 ? "" : "s"} sur ${clients.length}`}</p>
      </div>}
      <WorkspaceMetricStrip label={trUi("ui.dossiers_clients")} busy={loading} items={segments.map(item => ({
        id: item.key,
        label: item.key === "all" ? trUi("workspace.directory") : item.label,
        tone: item.key === "verified" ? "success" : item.key === "pending" ? "warning" : item.key === "blacklisted" ? "danger" : "neutral",
        value: loading || loadError ? "—" : clients.filter(item.matches).length,
        selected: item.key === segment,
        onSelect: () => setSegment(item.key),
      }))} />

      <WorkspaceCommandBar className="clients-mobile-command" label={trUi("ui.commandes_du_registre")}>
        <WorkspaceSearch label={trUi("ui.rechercher_nom_cin_telephone_email")} placeholder={trUi("workspace.search.clients")}
          clearLabel={trUi("workspace.clear_search")} value={search} onChange={setSearch} />
        {!loading && !loadError && clients.length > 1 && (
          <>
          <label className="workspace-sort"><span>{trUi("ui.trier_par")}</span>
            <select aria-label={trUi("ui.ordre_du_repertoire")} value={directoryOrder} onChange={event => setDirectoryOrder(event.target.value)}>
              {orderOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <div className="clients-mobile-sort">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="icon" aria-label={trUi("ui.ordre_du_repertoire")}><ArrowDownUp /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup value={directoryOrder} onValueChange={setDirectoryOrder}>
                  {orderOptions.map(option => <DropdownMenuRadioItem key={option.value} value={option.value}>{option.label}</DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          </>
        )}
      </WorkspaceCommandBar>
      {directoryReady && <div className="clients-mobile-chips" role="group" aria-label={trUi("ui.dossiers_clients")}>
        {["all", "pending", "verified", "blacklisted", "rejected"].filter(key => key !== "rejected" || rejectedCount > 0).map(key => {
          const item = segments.find(entry => entry.key === key)!;
          const labels: Record<string, string> = {
            all: lang === "ar" ? "الكل" : "Tous",
            pending: lang === "ar" ? "للتحقق" : "À vérifier",
            verified: lang === "ar" ? "تم التحقق" : "Vérifiés",
            blacklisted: trUi("workspace.blacklist"),
            rejected: lang === "ar" ? "مرفوضون" : "Rejetés",
          };
          return <button key={key} type="button" data-status={key} aria-pressed={segment === key} onClick={() => setSegment(key)}>
            {labels[key]} <bdi>{clients.filter(item.matches).length}</bdi>
          </button>;
        })}
      </div>}
      {!loading && !loadError && <div className={cn("contents", !search && segment === "all" && "clients-quiet-results")}><SectionResults label={trUi(displayed.length === 1 ? "clients.results_one" : "clients.results_many").replace("{count}", String(displayed.length))}
        onReset={search || segment !== "all" ? () => { setSearch(""); setSegment("all"); } : undefined} /></div>}

      {/* Liste : lignes compactes dans une seule surface sur mobile. */}
      {loading ? (
        <>
          <div className="mx-1 lg:hidden">
            <div className="overflow-hidden rounded-card border border-line bg-surface-card divide-y divide-line">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex min-h-18 items-center gap-3 px-4 py-3">
                  <Skeleton className="size-10 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-3/5" />
                    <Skeleton className="h-3 w-4/5" />
                    <Skeleton className="h-2.5 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="dispatch-people-grid hidden grid-cols-1 gap-3 sm:grid-cols-2 lg:grid lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-40 rounded-card" />
            ))}
          </div>
        </>
      ) : loadError ? (
        <SectionLoadError title={trUi("ui.repertoire_client_indisponible")} onRetry={loadData} />
      ) : displayed.length === 0 ? (
        <EmptyState icon="clients" title={trUi(search || segment !== "all" ? "clients.none_matching" : "clients.none")} description={trUi(search || segment !== "all" ? "clients.change_filters" : "clients.add_first")} />
      ) : (
        <>
          <div className="lg:hidden">
              <div className="client-mobile-list">
                {displayed.map((client) => (
                  <MobileClientRow key={client.id} client={client} onClick={() => handleView(client)} />
                ))}
              </div>
          </div>
          <div className="dispatch-people-grid hidden grid-cols-1 gap-3 sm:grid-cols-2 lg:grid lg:grid-cols-3">
            {displayed.map((c) => (
              <ClientCard key={c.id} client={c} onClick={() => handleView(c)} />
            ))}
          </div>
        </>
      )}

      {/* Modales */}
      {showForm && (
        <ClientFormDialog
          client={editing}
          role={role}
          onClose={closeForm}
          onSaved={() => { setShowForm(false); loadData(); }}
        />
      )}

      {selected && (
        <ClientDetailDialog
          client={selected}
          role={role}
          onClose={() => setSelected(null)}
          onEdit={() => { captureFormTrigger(); setEditing(selected); setSelected(null); setShowForm(true); }}
          onDelete={() => handleDelete(selected.id)}
          onInfractionsChanged={() => refreshClientInfractions(selected.id)}
        />
      )}
    </PageShell>
  );
}

function formatDisplayWords(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("fr-MA")
    .replace(/(^|[\s'’-])([a-zà-ÿ])/g, (_, separator: string, letter: string) => `${separator}${letter.toLocaleUpperCase("fr-MA")}`);
}

function getClientDisplayName(client: Client) {
  if (client.type === "company") return formatDisplayWords(client.companyName || "");
  return [formatDisplayWords(client.firstName || ""), formatDisplayWords(client.lastName || "")]
    .filter(Boolean)
    .join(" ");
}

function formatPhoneForDisplay(phone: string) {
  const trimmedPhone = phone.trim();
  if (!/^\+?212/.test(trimmedPhone)) return phone;

  let nationalNumber = trimmedPhone.replace(/^\+?212/, "").replace(/\D/g, "");
  if (nationalNumber.length === 10 && nationalNumber.startsWith("0")) {
    nationalNumber = nationalNumber.slice(1);
  }

  if (!nationalNumber) return "+212";
  const [firstDigit, ...rest] = nationalNumber;
  const groups = rest.join("").match(/.{1,2}/g) || [];
  return `+212 ${[firstDigit, ...groups].filter(Boolean).join(" ")}`;
}

function MobileClientRow({ client, onClick }: { client: Client; onClick: () => void }) {
  const { t, lang } = useI18n();
  const name = getClientDisplayName(client);
  const isCompany = client.type === "company";
  const initials = isCompany
    ? (client.companyName || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toLocaleUpperCase("fr-MA")
    : `${client.firstName?.trim()[0] || ""}${client.lastName?.trim()[0] || ""}`.toLocaleUpperCase("fr-MA");
  const status = CLIENT_KYC_STATUS[client.kycStatus as keyof typeof CLIENT_KYC_STATUS];
  const statusLabel = client.blacklisted ? t("workspace.blacklist") : client.kycStatus === "pending"
    ? lang === "ar" ? "للتحقق" : "À vérifier"
    : status ? t(`clients.kyc.${client.kycStatus}`) : client.kycStatus;
  const badgeTone = client.blacklisted || client.kycStatus === "rejected" ? "danger" : client.kycStatus === "verified" ? "verified" : "pending";
  const phone = client.phone.replace(/[\s().-]/g, "");
  const callable = /^\+?[0-9]{7,15}$/.test(phone);
  const reservationCount = client._count?.reservations ?? 0;
  const rentalLabel = t(reservationCount === 1 ? "clients.reservation_count_one" : "clients.reservation_count").replace("{count}", String(reservationCount));
  const identity = client.cin?.trim() || client.passportNumber?.trim();
  const identityLabel = client.cin?.trim() ? t("ui.cin") : t("ui.passeport");

  return (
    <div className="client-mobile-row">
      <button type="button" onClick={onClick} className="client-mobile-open"
        aria-label={t("clients.open_detail").replace("{name}", `\u2068${name}\u2069`)} />
      <span className="client-mobile-avatar" aria-hidden="true">{initials || "?"}</span>
      <div className="client-mobile-meta">
        <div className="client-mobile-name"><strong><bdi>{name}</bdi></strong><span className="client-mobile-badge" data-tone={badgeTone}>{statusLabel}</span></div>
        {(client.phone || client.city) && <p>{client.phone && <bdi dir="ltr">{formatPhoneForDisplay(client.phone)}</bdi>}{client.phone && client.city ? " · " : ""}{client.city && <bdi>{formatDisplayWords(client.city)}</bdi>}</p>}
        <p>{identity && <>{identityLabel} <bdi>{identity}</bdi> · </>}{rentalLabel}</p>
      </div>
      {callable && <Button asChild variant="outline" size="icon" className="client-mobile-call">
        <a href={`tel:${phone}`} aria-label={`${t("dispatch.reservations.call")} : ${name}`}><Phone aria-hidden="true" /></a>
      </Button>}
    </div>
  );
}

function ClientCard({ client: c, onClick }: { client: Client; onClick: () => void }) {
  const { t: trUi } = useI18n();
  const kyc = CLIENT_KYC_STATUS[c.kycStatus as keyof typeof CLIENT_KYC_STATUS];
  const isCompany = c.type === "company";
  const name = isCompany ? c.companyName : `${c.firstName} ${c.lastName}`;
  // Même garde que MobileClientRow : prénom/nom vide -> "" (pas "undefined").
  const initials = isCompany
    ? (c.companyName || "").split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase()
    : `${c.firstName?.[0] ?? ""}${c.lastName?.[0] ?? ""}`.toUpperCase();

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: motionDuration("fast"), ease: MOTION_EASE }}>
      <Card
        className={cn(
          "register-result cursor-pointer transition-[transform,scale] duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:border-ck-line-strong active:scale-[0.99] focus-visible:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand",
          c.blacklisted && "border-s-danger-solid"
        )}
        onClick={onClick}
        // P1-1 audit : carte cliquable = aussi activable au clavier (WCAG 2.1.1).
        // La carte ne contient aucun bouton : role="button" direct, sans imbrication.
        role="button"
        tabIndex={0}
        aria-label={trUi("clients.open_detail").replace("{name}", `\u2068${name ?? ""}\u2069`)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
      >
        <CardContent className="p-3">
          <div className="flex items-start gap-3">
            {/* Avatar — couleur douce stable par client (6 teintes),
                jamais d'avatar noir. Le blacklisté garde le rouge. */}
            <div
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                c.blacklisted ? "bg-danger-soft text-danger" : "bg-surface-subtle text-ck-muted border border-line"
              )}
              aria-hidden="true"
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              {/* N2 — le nom du client ressort */}
              <div className="flex items-center gap-1.5">
                {isCompany ? <AppIcon name="company" tone="neutral" size="sm" className="shrink-0" /> : <AppIcon name="client" tone="neutral" size="sm" className="shrink-0" />}
                <p className="h-data-1 truncate" title={name ?? undefined}><bdi>{name}</bdi></p>
              </div>
              {/* N4 — coordonnées discrètes */}
              <p className="h-meta mt-1 flex items-center gap-1.5">
                <AppIcon name="phone" tone="neutral" size="sm" className="shrink-0" /> <bdi dir="ltr" className="tabular-nums">{formatPhoneForDisplay(c.phone)}</bdi>
              </p>
              {c.city && (
                <p className="h-meta mt-0.5 flex items-center gap-1.5">
                  <AppIcon name="location" tone="neutral" size="sm" className="shrink-0" /> {c.city}
                </p>
              )}
            </div>
          </div>

          {/* N5 — statuts KYC / alertes */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {kyc && (
              <StatusBadge tone={kyc.color.replace("tone-", "") as StatusTone} label={trUi("clients.kyc_label").replace("{status}", trUi(`clients.kyc.${c.kycStatus}`))} />
            )}
            {(c.cin || c.passportNumber) && (
              <span className="workspace-record-id">{trUi(c.cin ? "ui.cin" : "ui.passeport")} <bdi>{c.cin || c.passportNumber}</bdi></span>
            )}
            <span className="text-xs text-ck-muted">{trUi(c._count?.reservations === 1 ? "clients.reservation_count_one" : "clients.reservation_count").replace("{count}", String(c._count?.reservations ?? 0))}</span>
            {c.blacklisted && (
              <StatusBadge tone="danger" icon="blacklist" label={trUi("workspace.blacklist")} />
            )}
          </div>

          {c._count && (
            <p className="h-meta mt-3 pt-2">
              {trUi("clients.reservation_count").replace("{count}", String(c._count.reservations))}
            </p>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}

function ClientDetailDialog({
  client: c,
  role,
  onClose,
  onEdit,
  onDelete,
  onInfractionsChanged,
}: {
  client: Client;
  role: string;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onInfractionsChanged: () => void;
}) {
  const { t: trUi } = useI18n();
  const [selectedInfraction, setSelectedInfraction] = useState<ClientInfraction | null>(null);
  // « Voir tout » locaux : listes limitées à 3 éléments dépliés.
  const [showAllReservations, setShowAllReservations] = useState(false);
  const [showAllInfractions, setShowAllInfractions] = useState(false);
  const kyc = CLIENT_KYC_STATUS[c.kycStatus as keyof typeof CLIENT_KYC_STATUS];
  const isCompany = c.type === "company";
  const name = isCompany ? c.companyName : `${c.firstName} ${c.lastName}`;
  const infractions = c.infractions || [];

  return (
    <>
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent layout="sections" className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div className={cn(
              "flex h-12 w-12 items-center justify-center rounded-full text-base font-bold",
              c.blacklisted ? "bg-danger-soft text-danger" : "bg-surface-subtle text-ck-muted border border-line"
            )}>
              {isCompany
                ? (c.companyName || "").split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase()
                : `${c.firstName?.[0] ?? ""}${c.lastName?.[0] ?? ""}`.toUpperCase()}
            </div>
            <div>
              <DialogTitle className="text-xl"><bdi dir="auto">{name}</bdi></DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-2 mt-1">
                {isCompany && <Badge variant="secondary">{trUi("ui.entreprise")}</Badge>}
                {kyc && (
                  <StatusBadge tone={kyc.color.replace("tone-", "") as StatusTone} label={trUi("clients.kyc_label").replace("{status}", trUi(`clients.kyc.${c.kycStatus}`))} />
                )}
                {c.blacklisted && (
                  <StatusBadge tone="danger" icon="blacklist" label={trUi("workspace.blacklist")} />
                )}
                <span className="h-meta">{trUi("ui.client_depuis")} {formatDate(c.createdAt)}</span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <DialogBody className="space-y-4">
        <DetailOverview items={[
          { label: trUi("reservation.second_driver.phone"), value: formatPhoneForDisplay(c.phone) || "—" },
          { label: trUi("ui.nationalite"), value: c.nationality || "—" },
          { label: trUi("ui.client_depuis"), value: formatDate(c.createdAt) },
        ]} />
        {/* Coordonnées */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InfoRow icon="phone" label={trUi("reservation.second_driver.phone")} value={formatPhoneForDisplay(c.phone)} />
          {c.email && <InfoRow icon="mail" label={trUi("login.email")} value={c.email} />}
          {c.address && <InfoRow icon="location" label={trUi("ui.adresse")} value={`${c.address}${c.city ? `, ${c.city}` : ""}`} />}
          <InfoRow icon="globe" label={trUi("ui.nationalite")} value={c.nationality || "—"} />
          {c.cin && <InfoRow icon="payment" label="CIN" value={c.cin} />}
          {c.passportNumber && <InfoRow icon="payment" label={trUi("ui.passeport")} value={c.passportNumber} />}
          {c.licenseNumber && <InfoRow icon="payment" label={trUi("reservation.second_driver.license")} value={c.licenseNumber} />}
          {c.licenseIssueDate && <InfoRow icon="calendar" label={trUi("ui.permis_delivre_le")} value={formatDate(c.licenseIssueDate)} />}
          {c.licenseExpiryDate && <InfoRow icon="calendar" label={trUi("ui.permis_expire_le")} value={formatDate(c.licenseExpiryDate)} />}
        </div>

        {/* Blacklist reason */}
        {c.blacklisted && c.blacklistReason && (
          <div className="rounded-lg bg-danger-soft p-3">
            <p className="h-eyebrow flex items-center gap-1.5 text-destructive">
              <AppIcon name="blacklist" size="sm" /> {trUi("ui.motif_du_blacklist")}
            </p>
            <p className="h-data-2 mt-1.5 font-normal text-destructive">{c.blacklistReason}</p>
          </div>
        )}

        {/* Notes */}
        {c.notes && (
          <div className="rounded-lg p-3 bg-surface-card">
            <p className="h-eyebrow">{trUi("ui.notes")}</p>
            <p className="h-data-2 mt-1.5 font-normal leading-relaxed text-ink-mute">{c.notes}</p>
          </div>
        )}

        {/* Historique réservations — 3 éléments puis « Voir tout »
            (aucun défilement interne : la feuille défile, pas la carte). */}
        {c.reservations && c.reservations.length > 0 && (
          <div>
            <p className="h-eyebrow mb-2">
              {c.reservations.length} réservation(s)
            </p>
            <div className="space-y-2">
              {(showAllReservations ? c.reservations : c.reservations.slice(0, 3)).map((r: any) => (
                <div key={r.id} className="flex items-center justify-between gap-3 rounded-lg p-2.5 bg-surface-card">
                  <div className="min-w-0">
                    <p className="h-data-2 truncate" title={`${r.vehicle.brand} ${r.vehicle.model}`}>{r.vehicle.brand} {r.vehicle.model}</p>
                    <p className="h-meta mt-0.5 tabular-nums">
                      <span className="h-ref me-1.5">{r.reference}</span>
                      {formatDate(r.startDate)} → {formatDate(r.endDate)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {r.totalTTC ? <span className="h-amount-sm">{formatMAD(r.totalTTC)}</span> : null}
                    <ReservationStatusBadge status={r.status} />
                  </div>
                </div>
              ))}
              {c.reservations.length > 3 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full gap-1 text-xs text-muted-foreground"
                  onClick={() => setShowAllReservations((v) => !v)}
                  aria-expanded={showAllReservations}
                >
                  {showAllReservations ? "Réduire" : `Voir tout (${c.reservations.length})`}
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Infractions — dossiers existants liés à ce client (module Infractions) */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="h-eyebrow flex items-center gap-1.5">
              <AppIcon name="infraction" tone="neutral" size="sm" /> {trUi("nav.infractions")}
            </p>
            {infractions.length > 0 && (
              <span className="h-meta tabular-nums text-muted-foreground">
                {infractions.length} dossier{infractions.length > 1 ? "s" : ""}
              </span>
            )}
          </div>

          {infractions.length === 0 ? (
            <div className="rounded-lg p-4 text-center bg-surface-card">
              <p className="h-meta text-muted-foreground">{trUi("ui.aucune_infraction_enregistree")}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {(showAllInfractions ? infractions : infractions.slice(0, 3)).map((inf) => {
                const statusLabel =
                  INFRACTION_STATUS_LABELS[inf.status as InfractionStatus] || inf.status;
                const statusColor =
                  INFRACTION_STATUS_COLORS[inf.status as InfractionStatus] ||
                  "bg-surface-field text-muted-foreground";
                const typeLabel =
                  INFRACTION_TYPE_LABELS[inf.type as InfractionType] || inf.type;
                return (
                  <button
                    key={inf.id}
                    type="button"
                    onClick={() => setSelectedInfraction(inf)}
                    className="flex w-full items-center justify-between gap-3 rounded-lg p-2.5 text-start transition-colors hover:bg-surface-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/45"
                  >
                    <div className="min-w-0">
                      <p className="h-data-2 truncate" title={typeLabel}>{typeLabel}</p>
                      <p className="h-meta mt-0.5 truncate tabular-nums" title={`${inf.reference} · ${formatDate(inf.offenseDate)}${inf.vehicle ? ` · ${vehicleLabel(inf.vehicle)}` : ""}`}>
                        <span className="h-ref me-1.5">{inf.reference}</span>
                        {formatDate(inf.offenseDate)}
                        {inf.vehicle ? ` · ${vehicleLabel(inf.vehicle)}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="flex flex-col items-end gap-1">
                        <span className="h-amount-sm">{formatMAD(inf.amount)}</span>
                        <span className={cn("status-chip h-badge", statusColor)}>{statusLabel}</span>
                      </div>
                      <AppIcon name="chevron-right" tone="neutral" size="sm" className="shrink-0" />
                    </div>
                  </button>
                );
              })}
              {infractions.length > 3 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full gap-1 text-xs text-muted-foreground"
                  onClick={() => setShowAllInfractions((v) => !v)}
                  aria-expanded={showAllInfractions}
                >
                  {showAllInfractions ? "Réduire" : `Voir tout (${infractions.length})`}
                </Button>
              )}
            </div>
          )}
        </div>

        {canTasrihDocument(role, "view") && (
          <TasrihDocumentsSection scope={{ clientId: c.id }} checklistMode="driverDeclaration" clientIdentityOnly role={role} />
        )}
        {/* Même hiérarchie d'actions que les autres fiches détail :
            « Supprimer » en contour danger à gauche, « Fermer » neutre,
            « Modifier » en action forte neutre. */}
        </DialogBody>
        <DialogFooter className="gap-2 sm:justify-between">
          {role === "admin" && <Button variant="destructive-outline" size="sm" className="gap-1.5" onClick={onDelete}>
            <AppIcon name="delete" size="sm" /> {trUi("common.delete")}
          </Button>}
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onClose}>{trUi("common.close")}</Button>
            <Button variant="ink" size="sm" className="gap-1.5" onClick={onEdit}>
              <AppIcon name="edit" size="sm" /> {trUi("common.edit")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {/* Ouverture du dossier d'infraction existant (composant du module Infractions) */}
    {selectedInfraction && (
      <InfractionDetailDialog
        initial={selectedInfraction}
        role={role}
        onClose={() => setSelectedInfraction(null)}
        onChanged={onInfractionsChanged}
      />
    )}
    </>
  );
}

function InfoRow({ icon, label, value }: { icon: AppIconName; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 rounded-lg p-3 bg-surface-card">
      <AppIcon name={icon} tone="neutral" size="sm" className="mt-0.5" />
      <div className="min-w-0">
        <p className="h-eyebrow">{label}</p>
        <p className="h-data-2 mt-1 break-words">{value}</p>
      </div>
    </div>
  );
}

function ClientFormDialog({
  client,
  role,
  onClose,
  onSaved,
}: {
  client: Client | null;
  role: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: trUi , lang } = useI18n();
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const canScan = canTasrihDocument(role, "upload");
  const isMobile = useIsMobile();
  const vision = canScan && isMobile && process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";
  const formRef = useRef<HTMLFormElement>(null);
  const scanActive = useRef(false);
  const submits = useRef(false);
  const savedId = useRef(client?.id);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [files, setFiles] = useState<Partial<Record<ClientScanKind, File>>>({});
  const [photos, setPhotos] = useState<Partial<Record<ClientScanKind, ClientPhotoPair>>>({});
  const [rotations, setRotations] = useState<Partial<Record<ClientScanKind, Partial<Record<ClientPhotoSide, number>>>>>({});
  const [reviewed, setReviewed] = useState(false);
  const [visionWarnings, setVisionWarnings] = useState<Partial<Record<ClientScanKind, string>>>({});
  const [visionRead, setVisionRead] = useState<Partial<Record<ClientScanKind, boolean>>>({});
  const visionValues = useRef<Partial<Record<ClientScanKind, Record<string, string>>>>({});
  const machineValues = useRef(new Map<string, string>());
  const touched = useRef(new Set<string>());
  const reviewRequired = vision && (Object.values(files).some(Boolean) || Object.values(photos).some(pair => pair?.front || pair?.back));
  const incompletePhotos = Object.values(photos).some(pair => Boolean(pair?.front) !== Boolean(pair?.back));
  const [scanFeedback, setScanFeedback] = useState<{
    kind: ClientScanKind;
    message: string;
    retry?: () => void;
    mobilePartial?: { fields: string[]; retry: () => void };
  }>();
  const partial = isMobile ? scanFeedback?.mobilePartial : undefined;
  const retry = partial?.retry ?? scanFeedback?.retry;
  const isEdit = !!client;

  function refreshVisionFields() {
    const suggested = { ...visionValues.current.PERMIS, ...visionValues.current.PIECE_IDENTITE };
    const keys = new Set([...machineValues.current.keys(), ...Object.keys(suggested)]);
    for (const key of keys) {
      const field = formRef.current?.elements.namedItem(key);
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) || touched.current.has(key)) continue;
      const previous = machineValues.current.get(key);
      if (field.value && field.value !== previous) continue;
      const next = suggested[key] || "";
      field.value = field.maxLength > 0 && next.length > field.maxLength ? "" : next;
      if (field.value) machineValues.current.set(key, field.value);
      else machineValues.current.delete(key);
    }
  }

  function resetVision(kind: ClientScanKind) {
    setVisionWarnings(current => ({ ...current, [kind]: undefined }));
    delete visionValues.current[kind];
    refreshVisionFields();
    setVisionRead(current => ({ ...current, [kind]: false }));
    setReviewed(false);
    setScanFeedback(current => current?.kind === kind ? undefined : current);
  }

  async function scanWithVision(kind: ClientScanKind) {
    if (scanActive.current || submits.current) return;
    const file = files[kind];
    const pair = photos[kind];
    if (!file && (!pair?.front || !pair.back)) return;
    scanActive.current = true;
    setScanning(true);
    setReviewed(false);
    const retry = () => void scanWithVision(kind);
    const report = (message: string, action?: () => void) => setScanFeedback({ kind, message, retry: action });
    report(tx("Préparation du document…", "جارٍ تجهيز الوثيقة…"));
    let pdf = false;
    try {
      pdf = Boolean(file && detectRealFileType(new Uint8Array(await file.slice(0, 12).arrayBuffer()))?.mime === "application/pdf");
      const { fields, conflicts, mrz, needsReview, mismatched, expired } = await readClientDocumentWithVision(kind, file
        ? [{ file }]
        : [{ file: pair!.front!, turns: rotations[kind]?.front }, { file: pair!.back!, turns: rotations[kind]?.back }],
      pdf,
      (page, total) => report(tx(`Lecture en cours (${page}/${total})…`, `جارٍ القراءة (${page}/${total})…`)));
      visionValues.current[kind] = fields;
      refreshVisionFields();
      setVisionRead(current => ({ ...current, [kind]: true }));
      const message = Object.keys(fields).length
        ? tx("Vérifiez les valeurs proposées et complétez les champs vides.", "تحقق من القيم المقترحة وأكمل الحقول الفارغة.")
        : tx("Aucun champ lisible. Reprenez les photos ou complétez les champs manuellement.", "لا توجد حقول مقروءة. أعد التصوير أو أكمل الحقول يدوياً.");
      const check = conflicts.length
        ? tx(" Une divergence a été détectée : vérifiez les champs manquants sur la pièce.", " يوجد اختلاف. تحقق من الحقول الفارغة على الوثيقة.")
        : mrz === "compared"
          ? tx(" Les champs lisibles de la bande MRZ ont été comparés.", " تمت مقارنة الحقول المقروءة مع السطر المقروء آلياً.")
          : mrz === "unverified"
            ? tx(" La bande MRZ n’a pas permis de confirmer les valeurs.", " تعذر تأكيد القيم عبر السطر المقروء آلياً.")
            : "";
      const review = mismatched
        ? tx(" Les faces ne semblent pas appartenir à la même pièce. Vérifiez les photos.", "لا يبدو أن الوجهين يعودان إلى الوثيقة نفسها. تحقق من الصور.")
        : needsReview
          ? tx(" Vérification manuelle nécessaire : le modèle, la face ou la bande MRZ n’a pas pu être confirmé.", "يلزم التحقق اليدوي: تعذر تأكيد الطراز أو الوجه أو السطر المقروء آلياً.")
          : "";
      const expiration = expired ? tx(" Attention : la pièce est expirée.", "تنبيه: انتهت صلاحية الوثيقة.") : "";
      setVisionWarnings(current => ({ ...current, [kind]: (check + review + expiration).trim() }));
      report(message, Object.keys(fields).length ? undefined : retry);
    } catch (error) {
      const code = error instanceof DocumentVisionError ? error.code : error instanceof Error ? error.name : "";
      const message = code === "quota"
        ? tx("Le quota gratuit de lecture est atteint. Réessayez plus tard ou complétez les champs manuellement.", "تم بلوغ حصة القراءة المجانية. حاول لاحقاً أو أكمل الحقول يدوياً.")
        : code === "not_configured" || code === "provider_access"
          ? tx("Le service de lecture n’est pas configuré sur cette prévisualisation.", "خدمة القراءة غير مهيّأة في هذه المعاينة.")
          : code === "authentication" || code === "forbidden"
            ? tx("La lecture nécessite une session autorisée. Reconnectez-vous.", "تتطلب القراءة جلسة مصرحاً بها. سجّل الدخول من جديد.")
            : ["timeout", "TimeoutError", "AbortError"].includes(code)
              ? tx("La lecture a pris trop de temps. Réessayez ou complétez les champs manuellement.", "استغرقت القراءة وقتاً طويلاً. حاول مجدداً أو أكمل الحقول يدوياً.")
              : code === "image_too_large"
                ? tx("Une image reste trop lourde après compression. Recadrez la photo ou importez un fichier plus léger.", "لا تزال الصورة كبيرة بعد ضغطها. أعد تأطيرها أو استورد ملفاً أصغر.")
                : ["provider_error", "invalid_result", "capacity"].includes(code)
                  ? tx("Le service de lecture n’a pas renvoyé de résultat utilisable. Réessayez.", "لم تُرجع خدمة القراءة نتيجة صالحة. حاول مجدداً.")
                  : pdf
                    ? tx("Le PDF n’a pas pu être lu. Vérifiez qu’il s’ouvre sans mot de passe.", "تعذرت قراءة ملف PDF. تأكد من فتحه دون كلمة مرور.")
                    : tx("L’image n’a pas pu être lue. Reprenez la photo ou réessayez.", "تعذرت قراءة الصورة. أعد التصوير أو حاول مجدداً.");
      report(tx("Cloudflare : ", "Cloudflare: ") + message, retry);
    } finally {
      scanActive.current = false;
      setScanning(false);
    }
  }

  async function scan(kind: ClientScanKind, file: File, pickAgain: () => void, side?: ClientPhotoSide) {
    if (scanActive.current || submits.current) return;
    scanActive.current = true;
    setScanning(true);
    const report = (message: string, retry?: () => void) => setScanFeedback({ kind, message, retry });
    const retryReading = () => void scan(kind, file, pickAgain, side);
    const noFieldsMessage = tx("Aucun champ reconnu. Essayez une photo nette et bien cadrée.", "لم يتم التعرف على أي حقل. جرّب صورة واضحة تظهر الوثيقة كاملة.");
    if (!vision) report(tx("Lecture du document en cours…", "جارٍ قراءة الوثيقة…"));
    let pdf = false;
    try {
      if (file.size > 10 * 1024 * 1024) {
        report(tx("Le fichier dépasse 10 Mo. Choisissez un fichier plus léger.", "يتجاوز حجم الملف 10 ميغابايت. اختر ملفًا أصغر."), pickAgain);
        return;
      }
      const fileType = detectRealFileType(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
      if (!fileType) {
        report(tx("Format non reconnu. Choisissez un PDF, JPEG, PNG ou WebP.", "صيغة غير معروفة. اختر ملف PDF أو JPEG أو PNG أو WebP."), pickAgain);
        return;
      }
      pdf = fileType.mime === "application/pdf";
      if (side && pdf) {
        report(tx("Choisissez une image pour cette face.", "اختر صورة لهذا الوجه."), pickAgain);
        return;
      }
      if (side) setPhotos(current => ({ ...current, [kind]: { ...current[kind], [side]: file } }));
      else setFiles(current => ({ ...current, [kind]: file }));
      if (vision) {
        resetVision(kind);
        if (side) setRotations(current => ({ ...current, [kind]: { ...current[kind], [side]: 0 } }));
        return;
      }
      const values = await readClientDocument(file, kind, pdf, isMobile, side);
      if (Object.keys(values).length === 0) {
        report(isMobile ? tx(
          "Le texte a été lu, mais aucune donnée n’a pu être associée aux champs du formulaire.",
          "تمت قراءة النص، لكن تعذّر ربط أي بيانات بحقول النموذج.",
        ) : noFieldsMessage, pickAgain);
        return;
      }
      let filled = 0;
      for (const [name, value] of Object.entries(values)) {
        const field = formRef.current?.elements.namedItem(name);
        if ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && !field.value.trim()) {
          field.value = value.slice(0, field.maxLength > 0 ? field.maxLength : undefined);
          filled++;
        }
      }
      const fields = kind === "PERMIS" ? [
        ["licenseNumber", trUi("ui.n_permis")],
        ["licenseIssueDate", tx("date de délivrance", "تاريخ إصدار الرخصة")],
        ["licenseExpiryDate", tx("date d’expiration", "تاريخ انتهاء الرخصة")],
        ["firstName", trUi("ui.prenom")],
        ["lastName", trUi("ui.nom")],
        ["firstNameAr", tx("prénom en arabe", "الاسم بالعربية")],
        ["lastNameAr", tx("nom en arabe", "النسب بالعربية")],
      ] : [
        ["address", tx("adresse en français", "العنوان بالفرنسية")],
        ["addressAr", tx("adresse en arabe", "العنوان بالعربية")],
        ["cin", "CIN"],
        ["firstName", trUi("ui.prenom")],
        ["lastName", trUi("ui.nom")],
        ["firstNameAr", tx("prénom en arabe", "الاسم بالعربية")],
        ["lastNameAr", tx("nom en arabe", "النسب بالعربية")],
      ];
      const nextFaceNeeded = side && !photos[kind]?.[side === "front" ? "back" : "front"];
      const missing = fields.filter(([name]) => {
        const field = formRef.current?.elements.namedItem(name);
        return (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && !field.value.trim();
      }).map(([, label]) => label);
      setScanFeedback({
        kind,
        message: filled
          ? tx("Champs préremplis. Vérifiez les valeurs avant d’enregistrer.", "تم ملء بعض الحقول. تحقق من القيم قبل الحفظ.")
          : tx("Aucun champ vide reconnu. Le fichier reste prêt à joindre.", "لم يتم التعرف على حقول فارغة. الملف جاهز للإرفاق."),
        mobilePartial: !nextFaceNeeded && missing.length ? { fields: missing, retry: pickAgain } : undefined,
      });
    } catch (error) {
      if (error instanceof ClientDocumentNoTextError) {
        report(isMobile ? tx("Aucun texte lisible détecté. Essayez un autre fichier ou reprenez la photo.", "لم يتم العثور على نص مقروء. جرّب ملفًا آخر أو أعد التصوير.") : noFieldsMessage, pickAgain);
      } else if (error instanceof ClientDocumentReaderTimeoutError) {
        report(tx(
          "La lecture a pris trop de temps. Réessayez ou complétez les champs manuellement. Le fichier est prêt à joindre.",
          "استغرقت القراءة وقتًا طويلاً. أعد المحاولة أو أكمل الحقول يدويًا. الملف جاهز للإرفاق.",
        ), retryReading);
      } else if (error instanceof ClientDocumentReaderUnavailableError) {
        report(tx("Le moteur de lecture n’a pas pu se charger. Vérifiez votre connexion, puis réessayez.", "تعذّر تحميل محرّك القراءة. تحقّق من الاتصال ثم أعد المحاولة."), retryReading);
      } else {
        report(pdf
          ? tx("Le PDF n’a pas pu être lu. Essayez un PDF lisible et sans mot de passe.", "تعذّرت قراءة ملف PDF. جرّب ملفًا صالحًا وغير محمي بكلمة مرور.")
          : tx("L’image n’a pas pu être lue. Essayez une autre photo.", "تعذّرت قراءة الصورة. جرّب صورة أخرى."), pickAgain);
      }
    } finally {
      scanActive.current = false;
      setScanning(false);
    }
  }

  const close = () => {
    if (submits.current || scanActive.current) return;
    if (!client && savedId.current) onSaved();
    else onClose();
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submits.current || scanActive.current || incompletePhotos || (reviewRequired && !reviewed)) return;
    submits.current = true;
    setSaving(true);
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());

    let attaching = false;
    let preparing = true;
    try {
      const attachments = { ...files };
      if (canScan) {
        for (const kind of ["PIECE_IDENTITE", "PERMIS"] as const) {
          const pair = photos[kind];
          if (pair?.front && pair.back) attachments[kind] = await createClientPhotoAttachment(pair.front, pair.back, vision ? rotations[kind] : undefined);
        }
      }
      preparing = false;
      const res = await fetch(savedId.current ? `/api/clients/${savedId.current}` : "/api/clients", {
        method: savedId.current ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const saved = await res.json();
      if (!res.ok) {
        toast.error(localizeApiError(saved.error, lang) || trUi("message.erreur"));
        return;
      }
      savedId.current = savedId.current || saved.id;
      const clientId = savedId.current;
      for (const kind of ["PIECE_IDENTITE", "PERMIS"] as const) {
        const file = attachments[kind];
        if (!canScan || !file) continue;
        attaching = true;
        const upload = clientId && await uploadTasrihDocument(file, {
          scope: { clientId }, kind, identityType: kind === "PIECE_IDENTITE" ? "CNIE" : null,
        });
        if (!upload || !upload.ok) throw new Error("Document non confirmé");
        setFiles(current => ({ ...current, [kind]: undefined }));
        setPhotos(current => ({ ...current, [kind]: undefined }));
      }
      toast.success(trUi(isEdit ? "clients.saved" : "clients.added"));
      onSaved();
    } catch {
      toast.error(preparing
        ? tx("Les deux photos n’ont pas pu être réunies. Reprenez les photos ou importez un PDF.", "تعذّر جمع الصورتين. أعد التقاطهما أو استورد ملف PDF.")
        : attaching
        ? tx("Les pièces non confirmées sont conservées dans ce formulaire. Réessayez sans recréer le client.", "الوثائق غير المؤكدة ما زالت في النموذج. أعد المحاولة دون إنشاء عميل جديد.")
        : trUi("message.erreur"));
    } finally {
      submits.current = false;
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent layout="sections" className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{trUi(isEdit ? "clients.edit_title" : "ui.ajouter_un_client")}</DialogTitle>
          <DialogDescription>
            {trUi("ui.renseignez_les_informations_du_client_cin_obligatoire_pour_l")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} ref={formRef} data-dialog-form="" onInputCapture={vision ? event => {
          const field = event.target;
          if ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && field.name) {
            touched.current.add(field.name);
            machineValues.current.delete(field.name);
            setReviewed(false);
          }
        } : undefined}>
          <DialogBody className="space-y-4">
          <FormNav items={[
            ...(canScan ? [{ id: "client-scan", label: { fr: "Scan", ar: "المسح" } }] : []),
            { id: "client-identite", label: { fr: "Identité", ar: "الهوية" } },
            { id: "client-pieces", label: { fr: "Pièces", ar: "الوثائق" } },
            { id: "client-permis", label: { fr: "Permis", ar: "رخصة السياقة" } },
            { id: "client-coordonnees", label: { fr: "Coordonnées", ar: "معلومات الاتصال" } },
            ...(canScan ? [{ id: "client-tasrih", label: "Tasrih" }] : []),
            { id: "client-statut", label: { fr: "Statut et notes", ar: "الحالة والملاحظات" } },
          ]} />
          {canScan && <fieldset id="client-scan" className="space-y-3 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-semibold">{tx("Scanner et joindre les pièces", "مسح الوثائق وإرفاقها")}</legend>
            {vision && <p className="text-sm font-medium">{tx("Lecture : Cloudflare", "القراءة: Cloudflare")}</p>}
            <p className="text-sm text-muted-foreground">{vision
              ? tx("Carte à plat, entière, bien éclairée, sans reflet. Vérifiez l’aperçu de chaque face avant de lancer la lecture Cloudflare. Si vous importez un PDF, toutes ses pages sont lues.", "ضع البطاقة مسطّحة وكاملة في إضاءة جيدة وبدون انعكاس. راجع معاينة كل وجه قبل بدء القراءة عبر Cloudflare. تُقرأ جميع صفحات ملف PDF المستورد.")
              : isMobile
              ? tx("Photographiez le recto puis le verso de chaque carte, ou importez un PDF regroupant les deux faces. Les pièces sont jointes à l’enregistrement.", "صوّر الوجه الأمامي ثم الخلفي لكل بطاقة، أو استورد ملف PDF يجمع الوجهين. تُرفق الوثائق عند الحفظ.")
              : tx("Les photos et les quatre premières pages d’un PDF peuvent préremplir les champs vides. Pour joindre les deux faces d’une pièce, importez un PDF qui les regroupe. Les pièces sont jointes à l’enregistrement.", "يمكن للصور وأول أربع صفحات من ملف PDF ملء الحقول الفارغة. لإرفاق الواجهتين، استورد ملف PDF يجمعهما. تُرفق الوثائق عند الحفظ.")}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["PIECE_IDENTITE", "PERMIS"] as const).map(kind => <div key={kind}>
                <ClientDocumentScan kind={kind} file={files[kind]} photos={photos[kind]} twoSided={isMobile} disabled={scanning || saving} ar={ar}
                vision={vision ? {
                  turns: rotations[kind] ?? {},
                  read: Boolean(visionRead[kind]),
                  onRead: () => void scanWithVision(kind),
                  onRotate: side => {
                    resetVision(kind);
                    setRotations(current => ({ ...current, [kind]: { ...current[kind], [side]: ((current[kind]?.[side] ?? 0) + 1) % 4 } }));
                  },
                } : undefined}
                onPick={(file, pickAgain, side) => void scan(kind, file, pickAgain, side)} onRemove={side => {
                  if (vision) resetVision(kind);
                  if (side) setPhotos(current => ({ ...current, [kind]: { ...current[kind], [side]: undefined } }));
                  else setFiles(current => ({ ...current, [kind]: undefined }));
                  setScanFeedback(current => current?.kind === kind ? undefined : current);
                }} />
                {vision && visionWarnings[kind] && <p role="status" className="mt-2 text-sm font-medium">{visionWarnings[kind]}</p>}
              </div>)}
            </div>
            <p className="text-sm" role="status">{partial
              ? tx(
                `Lecture partielle. À compléter : ${partial.fields.join(", ")}. Vérifiez les valeurs avant d’enregistrer.`,
                `قراءة جزئية. الحقول التي تحتاج إلى استكمال: ${partial.fields.join("، ")}. تحقق من القيم قبل الحفظ.`,
              )
              : scanFeedback?.message}</p>
            {retry && <Button type="button" variant="outline" size="sm" className="min-h-11"
              disabled={scanning || saving} onClick={retry}>{tx("Réessayer", "إعادة المحاولة")}</Button>}
          </fieldset>}

          <FormSection id="client-identite" icon="client" title={tx("Identité", "الهوية")}>
          <div className="space-y-1.5">
            <Label htmlFor="type">{trUi("ui.type_de_client")}</Label>
            <Select name="type" defaultValue={client?.type || "individual"}>
              <SelectTrigger id="type" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="individual">{trUi("ui.particulier")}</SelectItem>
                <SelectItem value="company">{trUi("ui.entreprise")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">{trUi("ui.prenom")}</Label>
              <Input id="firstName" name="firstName" required defaultValue={client?.firstName} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName">{trUi("ui.nom")}</Label>
              <Input id="lastName" name="lastName" required defaultValue={client?.lastName} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="companyName">{trUi("ui.raison_sociale_si_entreprise")}</Label>
            <Input id="companyName" name="companyName" defaultValue={client?.companyName || ""} />
          </div>

          </FormSection>

          <FormSection id="client-pieces" icon="document" title={tx("Pièces", "الوثائق")}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cin">{trUi("ui.cin_8_caracteres")}</Label>
              <Input id="cin" name="cin" defaultValue={client?.cin || ""} placeholder="EE123456" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="passportNumber">{trUi("ui.n_passeport_si_etranger")}</Label>
              <Input id="passportNumber" name="passportNumber" defaultValue={client?.passportNumber || ""} />
            </div>
          </div>

          </FormSection>

          <FormSection id="client-permis" icon="document-signed" title={tx("Permis", "رخصة السياقة")}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="licenseNumber">{trUi("ui.n_permis")}</Label>
              <Input id="licenseNumber" name="licenseNumber" defaultValue={client?.licenseNumber || ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="licenseCountry">{trUi("ui.pays_du_permis")}</Label>
              <Input id="licenseCountry" name="licenseCountry" defaultValue={client?.licenseCountry || "Maroc"} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="licenseIssueDate">{trUi("ui.permis_delivre_le")}</Label>
              <Input id="licenseIssueDate" name="licenseIssueDate" type="date" defaultValue={client?.licenseIssueDate ? new Date(client.licenseIssueDate).toISOString().split("T")[0] : ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="licenseExpiryDate">{trUi("ui.permis_expire_le")}</Label>
              <Input id="licenseExpiryDate" name="licenseExpiryDate" type="date" defaultValue={client?.licenseExpiryDate ? new Date(client.licenseExpiryDate).toISOString().split("T")[0] : ""} />
            </div>
          </div>

          </FormSection>

          <FormSection id="client-coordonnees" icon="phone" title={tx("Coordonnées", "معلومات الاتصال")}>
          <div className="space-y-1.5">
            <Label htmlFor="phone">{trUi("ui.telephone")}</Label>
            <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required defaultValue={client?.phone} placeholder="+212 6XX-XXXXXX" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="email">{trUi("login.email")}</Label>
              <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" defaultValue={client?.email || ""} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="city">{trUi("ui.ville")}</Label>
              <Input id="city" name="city" defaultValue={client?.city || ""} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nationality">{trUi("ui.nationalite")}</Label>
            <select
              id="nationality"
              name="nationality"
              defaultValue={client?.nationality || "Marocaine"}
              className="flex h-10 w-full rounded-md border border-line bg-surface-field px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20"
            >
              <option value="Marocaine">{trUi("ui.marocaine")}</option>
              <option value="Française">{trUi("ui.francaise")}</option>
              <option value="Espagnole">{trUi("ui.espagnole")}</option>
              <option value="Belge">{trUi("ui.belge")}</option>
              <option value="Italienne">{trUi("ui.italienne")}</option>
              <option value="Allemande">{trUi("ui.allemande")}</option>
              <option value="Tunisienne">{trUi("ui.tunisienne")}</option>
              <option value="Algérienne">{trUi("ui.algerienne")}</option>
              <option value="Égyptienne">{trUi("ui.egyptienne")}</option>
              <option value="Sénégalaise">{trUi("ui.senegalaise")}</option>
              <option value="Ivoirienne">{trUi("ui.ivoirienne")}</option>
              <option value="Malianne">{trUi("ui.malianne")}</option>
              <option value="Britannique">{trUi("ui.britannique")}</option>
              <option value="Américaine">{trUi("ui.americaine")}</option>
              <option value="Canadienne">{trUi("ui.canadienne")}</option>
              <option value="Portugaise">{trUi("ui.portugaise")}</option>
              <option value="Néerlandaise">{trUi("ui.neerlandaise")}</option>
              <option value="Suisse">{trUi("ui.suisse")}</option>
              <option value="Autre">{trUi("ui.autre")}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="address">{trUi("ui.adresse")}</Label>
            <Textarea id="address" name="address" defaultValue={client?.address || ""} rows={2} />
          </div>

          </FormSection>

          {canScan && <div id="client-tasrih"><ClientTasrihProfileFields profile={client} ar={ar} /></div>}

          <FormSection id="client-statut" icon="checklist" title={tx("Statut et notes", "الحالة والملاحظات")}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="kycStatus">{trUi("ui.statut_kyc")}</Label>
              <Select name="kycStatus" defaultValue={client?.kycStatus || "pending"}>
                <SelectTrigger id="kycStatus" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(CLIENT_KYC_STATUS).map(([k]) => (
                    <SelectItem key={k} value={k}>{trUi(`clients.kyc.${k}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">{trUi("ui.notes")}</Label>
            <Textarea id="notes" name="notes" defaultValue={client?.notes || ""} rows={2} />
          </div>

          {reviewRequired && <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={reviewed} disabled={scanning || saving} onChange={event => setReviewed(event.target.checked)} />
            {tx("J’ai vérifié les champs avec les pièces avant l’enregistrement.", "تحققت من الحقول بمقارنتها بالوثائق قبل الحفظ.")}
          </label>}
          </FormSection>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={saving || scanning}>{trUi("common.cancel")}</Button>
            <Button type="submit" disabled={saving || scanning || incompletePhotos || (reviewRequired && !reviewed)} variant="brand">
              {saving ? trUi("common.saving") : isEdit ? trUi("common.save") : trUi("common.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
