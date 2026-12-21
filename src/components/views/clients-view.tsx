"use client";

import { DetailOverview } from "@/components/shared/detail-overview";

import { RegisterOverview } from "@/components/shared/register-overview";
import { useI18n , localizeApiError } from "@/lib/i18n";

import { useState, useEffect, useCallback, useRef } from "react";
import { useInitialSearch } from "@/hooks/use-initial-search";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
import { AppHeader, PageHeaderBanner } from "@/components/shared/app-header";
import { useNavigationReady } from "@/components/shared/navigation-readiness";
import { FilterBar } from "@/components/shared/filter-bar";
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

interface Client {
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
  const { t: trUi } = useI18n();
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
    const res = await fetch(`/api/clients/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success(trUi("clients.deleted"));
      setSelected(null);
      loadData();
    } else {
      toast.error(trUi("clients.delete_failed"));
    }
  };

  const clientCount = trUi(clients.length === 1 ? "clients.count_one" : "clients.count_many").replace("{count}", String(clients.length));
  const headerSubtitle = <><span className="font-medium text-text-body tabular-nums">{clientCount}</span> · {trUi("clients.kyc_description")}</>;
  const mobileHeaderSubtitle = <span className="font-medium text-text-body tabular-nums">{clientCount}</span>;
  const handleAddClient = () => { captureFormTrigger(); setEditing(null); setShowForm(true); };
  const headerActions = (
    <Button onClick={handleAddClient} className="w-full sm:w-auto" variant="brand">
      <AppIcon name="add" size="sm" /> {trUi("ui.ajouter_un_client")}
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
    { key: "blacklisted", label: trUi("clients.blacklisted"), matches: (client: Client) => client.blacklisted },
  ];
  const [directoryOrder, setDirectoryOrder] = useState("default");
  const displayed = clients.filter(segments.find(item => item.key === segment)!.matches);

  if (directoryOrder === "rentals") displayed.sort((a, b) => (b._count?.reservations ?? 0) - (a._count?.reservations ?? 0));
  if (directoryOrder === "name") displayed.sort((a, b) => (a.companyName || a.lastName).localeCompare(b.companyName || b.lastName, "fr"));

  return (
    <PageShell
      className="max-lg:gap-4"
      header={<>
        <div className="contents lg:hidden">
          <AppHeader variant="page" title={trUi("search.group.clients")} subtitle={mobileHeaderSubtitle} mobileActions={headerActions} className="max-lg:pb-0" />
        </div>
        <div className="hidden lg:contents">
          <PageHeaderBanner title={trUi("search.group.clients")} subtitle={headerSubtitle} actions={headerActions} />
        </div>
      </>}
    >

      <FilterBar contentClassName="block">
        <div className="relative">
          <AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2" />
          <Input
            aria-label={trUi("ui.rechercher_nom_cin_telephone_email")}
            placeholder={trUi("ui.rechercher_nom_cin_telephone_email")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="ps-9"
          />
        </div>
      </FilterBar>

      <RegisterOverview title={trUi("ui.dossiers_clients")}>
      <div className="workspace-stats workspace-stats-filters" role="group" aria-label={trUi("ui.dossiers_clients")}>
        {segments.map(item => <button key={item.key} type="button" aria-pressed={item.key === segment}
          onClick={() => setSegment(item.key)}><span className="workspace-stat-icon"><AppIcon name="clients" size="lg" /></span><span>{item.label}</span><b>{loading || loadError ? "—" : clients.filter(item.matches).length}</b></button>)}
      </div>
      </RegisterOverview>

      {!loading && !loadError && clients.length > 1 && <label className="studio-order">{trUi("ui.ordre_du_repertoire")}
        <select value={directoryOrder} onChange={e => setDirectoryOrder(e.target.value)}>
          <option value="default">{trUi("ui.ordre_initial")}</option><option value="rentals">{trUi("ui.plus_de_locations")}</option><option value="name">{trUi("ui.nom_de_a_a_z")}</option>
        </select>
      </label>}
      {!loading && !loadError && <SectionResults label={trUi(displayed.length === 1 ? "clients.results_one" : "clients.results_many").replace("{count}", String(displayed.length))}
        onReset={search || segment !== "all" ? () => { setSearch(""); setSegment("all"); } : undefined} />}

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
          <div className="mx-1 lg:hidden">
            <div className="module-record-card overflow-hidden rounded-card border border-line bg-surface-card">
              <div className="client-mobile-list divide-y divide-line">
                {displayed.map((client) => (
                  <MobileClientRow key={client.id} client={client} onClick={() => handleView(client)} />
                ))}
              </div>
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
  const { t } = useI18n();
  const name = getClientDisplayName(client);
  const isCompany = client.type === "company";
  const initials = isCompany
    ? (client.companyName || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toLocaleUpperCase("fr-MA")
    : `${client.firstName?.trim()[0] || ""}${client.lastName?.trim()[0] || ""}`.toLocaleUpperCase("fr-MA");
  const status = CLIENT_KYC_STATUS[client.kycStatus as keyof typeof CLIENT_KYC_STATUS];
  const statusLabel = client.blacklisted ? t("ui.blackliste") : status ? t(`clients.kyc.${client.kycStatus}`) : client.kycStatus;
  const statusClass = client.blacklisted || client.kycStatus === "rejected"
    ? "bg-danger-soft text-danger"
    : client.kycStatus === "verified"
      ? "bg-success-soft text-success"
      : "bg-warning-soft text-warning";
  const reservationCount = client._count?.reservations ?? 0;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("clients.open_detail").replace("{name}", `\u2068${name}\u2069`)}
      className={cn(
        "flex min-h-18 w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-surface-hover active:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand",
        client.blacklisted && "border-s-[3px] border-s-danger-solid",
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface-subtle text-sm font-semibold text-text-subtitle" aria-hidden="true">
        {initials || "?"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center justify-between gap-2 text-sm leading-4">
          <span className="truncate font-semibold text-ink" title={name}><bdi>{name}</bdi></span>
          <span className={cn("inline-flex h-5 shrink-0 items-center rounded-full px-2.5 text-xs font-medium", statusClass)}>
            {statusLabel}
          </span>
        </span>
        <span className="block truncate text-sm leading-[14px] text-ck-muted tabular-nums" title={`${formatPhoneForDisplay(client.phone)}${client.city ? ` · ${formatDisplayWords(client.city)}` : ""}`}>
          <bdi dir="ltr">{formatPhoneForDisplay(client.phone)}</bdi>{client.city ? ` · ${formatDisplayWords(client.city)}` : ""}
        </span>
        <span className="block truncate text-xs leading-3 text-ck-subtle tabular-nums" title={`CIN \u2068${client.cin?.trim() || "—"}\u2069 · ${t("clients.reservation_count").replace("{count}", String(reservationCount))}`}>
          CIN <bdi dir="ltr">{client.cin?.trim() || "—"}</bdi> · {t("clients.reservation_count").replace("{count}", String(reservationCount))}
        </span>
      </span>
    </button>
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
          c.blacklisted && ""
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
                c.blacklisted ? "bg-danger text-danger-foreground dark:bg-danger-soft dark:text-danger" : avatarTintClass(c.id || name || "")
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
            {c.cin && (
              <span className="plate-chip">{trUi("ui.cin")} {c.cin}</span>
            )}
            {c.blacklisted && (
              <StatusBadge tone="danger" icon="blacklist" label={trUi("ui.blackliste")} />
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
              c.blacklisted ? "bg-danger text-danger-foreground dark:bg-danger-soft dark:text-danger" : avatarTintClass(c.id || name || "")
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
                  <StatusBadge tone="danger" icon="blacklist" label={trUi("ui.blackliste")} />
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

        {/* Même hiérarchie d'actions que les autres fiches détail :
            « Supprimer » en contour danger à gauche, « Fermer » neutre,
            « Modifier » en action forte neutre. */}
        </DialogBody>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="destructive-outline" size="sm" className="gap-1.5" onClick={onDelete}>
            <AppIcon name="delete" size="sm" /> {trUi("common.delete")}
          </Button>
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
  onClose,
  onSaved,
}: {
  client: Client | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: trUi , lang } = useI18n();
  const [saving, setSaving] = useState(false);
  const isEdit = !!client;

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());

    try {
      const url = isEdit ? `/api/clients/${client!.id}` : "/api/clients";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        toast.success(trUi(isEdit ? "clients.saved" : "clients.added"));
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
      <DialogContent layout="sections" className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{trUi(isEdit ? "clients.edit_title" : "ui.ajouter_un_client")}</DialogTitle>
          <DialogDescription>
            {trUi("ui.renseignez_les_informations_du_client_cin_obligatoire_pour_l")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} data-dialog-form="">
          <DialogBody className="space-y-4">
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

          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{trUi("common.cancel")}</Button>
            <Button type="submit" disabled={saving} variant="brand">
              {saving ? trUi("common.saving") : isEdit ? trUi("common.save") : trUi("common.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
