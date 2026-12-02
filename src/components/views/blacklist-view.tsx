"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/sonner-util";

import { Skeleton } from "@/components/ui/skeleton";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";

import { AppIcon } from "@/components/shared/app-icon";
import { PageShell } from "@/components/ui/PageShell";
import { AppHeader, PageHeaderBanner } from "@/components/shared/app-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { SectionResults, SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";

interface BlacklistedClient {
  id: string;
  type: string;
  firstName: string;
  lastName: string;
  companyName?: string | null;
  cin?: string | null;
  phone: string;
  email?: string | null;
  city?: string | null;
  blacklisted: boolean;
  blacklistReason?: string | null;
  updatedAt: string;
  _count?: { reservations: number };
}

export function BlacklistView() {
  const [records, setRecords] = useState<BlacklistedClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [allClients, setAllClients] = useState<BlacklistedClient[]>([]);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [selectedClient, setSelectedClient] = useState<BlacklistedClient | null>(null);
  const [addReason, setAddReason] = useState("");
  const [addClientId, setAddClientId] = useState("");

  const query = search.trim().toLocaleLowerCase();
  const clients = records.filter(c => !query || [`${c.firstName} ${c.lastName}`, c.companyName, c.cin, c.phone].some(value => value?.toLocaleLowerCase().includes(query)));

  const latestRequest = useRef(0);
  const loadData = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
    try {
      const [blRes, allRes] = await Promise.all([
        fetch("/api/clients/blacklisted"),
        fetch("/api/clients"),
      ]);
      if (!blRes.ok) throw new Error("Liste noire indisponible");
      {
        const data: BlacklistedClient[] = await blRes.json();
        if (request === latestRequest.current) setRecords(data);
      }
      if (allRes.ok) {
        const all: BlacklistedClient[] = await allRes.json();
        if (request === latestRequest.current) setAllClients(all.filter(c => !c.blacklisted));
      }
    } catch {
      if (request !== latestRequest.current) return;
      setLoadError(true); } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleUnblock = async (client: BlacklistedClient) => {
    if (!confirm(`Débloquer ${client.firstName} ${client.lastName} ?`)) return;
    try {
      const res = await fetch(`/api/clients/${client.id}/blacklist`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blacklisted: false }),
      });
      if (!res.ok) throw new Error();
      toast.success("Client débloqué");
      loadData();
    } catch {
      toast.error("Impossible de débloquer ce client.");
    }
  };

  const handleAddBlacklist = async () => {
    if (!addClientId) {
      toast.error("Sélectionnez un client");
      return;
    }
    if (!addReason.trim()) {
      toast.error("Veuillez indiquer le motif du blacklist");
      return;
    }
    try {
      const res = await fetch(`/api/clients/${addClientId}/blacklist`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blacklisted: true, reason: addReason }),
      });
      if (!res.ok) throw new Error();
      toast.success("Client ajouté à la liste noire");
      setShowAddDialog(false);
      setAddReason("");
      setAddClientId("");
      loadData();
    } catch {
      toast.error("Impossible d’ajouter ce client à la liste noire.");
    }
  };

  const headerTitle = <span className="flex items-center gap-2"><AppIcon name="blacklist" tone="danger" size="md" /> Liste noire</span>;
  const headerSubtitle = <><span className="font-medium text-text-body tabular-nums">{loading || loadError ? "—" : records.length} clients</span> sur liste noire · Bloque toute nouvelle réservation</>;
  const headerActions = <Button onClick={() => setShowAddDialog(true)} className="h-11 w-full gap-2 rounded-xl px-5 font-semibold sm:w-auto" variant="brand"><AppIcon name="blacklist" size="sm" /> Ajouter à la liste noire</Button>;

  return (
    <PageShell
      header={<>
        <div className="contents lg:hidden">
          <AppHeader variant="page" title={headerTitle} subtitle={headerSubtitle} mobileActions={headerActions} className="max-lg:mt-1" />
        </div>
        <div className="hidden lg:contents">
          <PageHeaderBanner title={headerTitle} subtitle={headerSubtitle} actions={headerActions} />
        </div>
      </>}
    >

      {/* Alerte — pas de <Card> ici : la règle globale non layerée
          `globals.css:1353` ([data-slot="card"] { background-color:
          var(--surface-card) }) écrase tout `bg-*` passé à Card
          (le `bg-destructive/10` d'origine ne rendait déjà que blanc).
          La div reproduit le rendu Card à l'identique, teinte comprise. */}
      <div className="flex flex-col gap-3 rounded-card border border-border bg-danger-soft shadow-hairline dark:border-line dark:shadow-none">
        <CardContent className="flex items-start gap-3 p-3">
          <AppIcon name="attention" tone="danger" size="md" className="mt-0.5 shrink-0" />
          <div>
            <p className="h-data-2 text-destructive">
              Les clients sur liste noire ne peuvent pas effectuer de nouvelles réservations
            </p>
            <p className="h-meta mt-1 text-destructive/90">
              Le motif du blacklist est enregistré pour traçabilité. Le déblocage est possible à tout moment avec confirmation.
            </p>
          </div>
        </CardContent>
      </div>

      {/* Recherche */}
      <FilterBar contentClassName="block">
        <div className="relative">
          <AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2" />
          <Input
            aria-label="Rechercher dans la liste noire (nom, CIN, téléphone)..."
            placeholder="Rechercher dans la liste noire (nom, CIN, téléphone)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="ps-9"
          />
        </div>
      </FilterBar>

      {!loading && !loadError && <SectionResults label={`${clients.length} résultat${clients.length === 1 ? "" : "s"}`}
        onReset={search ? () => setSearch("") : undefined} resetLabel="Effacer la recherche" />}
      {/* Liste */}
      {loading ? (
        <div className="dispatch-people-grid grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="rounded-card border border-line bg-surface-card p-3">
              <div className="flex items-start gap-3">
                <Skeleton className="size-11 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-3/5" />
                  <Skeleton className="h-3 w-4/5" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <Skeleton className="mt-3 h-16 w-full rounded-lg" />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <SectionLoadError title="Liste noire indisponible" onRetry={loadData} />
      ) : clients.length === 0 ? (
        <EmptyState icon="client-verified" title={search ? "Aucun client ne correspond" : "Aucun client sur liste noire"} description={search ? "Modifiez votre recherche pour consulter d’autres dossiers." : "Les clients bloqués apparaîtront ici."} />
      ) : (
        <div className="dispatch-people-grid grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {clients.map((c) => (
            <BlacklistCard key={c.id} client={c} onUnblock={() => handleUnblock(c)} />
          ))}
        </div>
      )}

      {/* Modale ajout */}
      {showAddDialog && (
        <Dialog open onOpenChange={(o) => !o && setShowAddDialog(false)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AppIcon name="blacklist" tone="danger" size="md" /> Ajouter à la liste noire
              </DialogTitle>
              <DialogDescription>
                Le client sélectionné ne pourra plus effectuer de réservations tant qu'il reste sur la liste noire.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="client">Client à bloquer *</Label>
                <Select value={addClientId} onValueChange={setAddClientId}>
                  <SelectTrigger id="client"><SelectValue placeholder="Sélectionner un client..." /></SelectTrigger>
                  <SelectContent>
                    {allClients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName || `${c.firstName} ${c.lastName}`} {c.cin ? `· CIN ${c.cin}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {allClients.length === 0 && (
                  <p className="text-xs text-muted-foreground">Tous les clients sont déjà sur liste noire.</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reason">Motif du blacklist *</Label>
                <Textarea
                  id="reason"
                  value={addReason}
                  onChange={(e) => setAddReason(e.target.value)}
                  rows={4}
                  placeholder="Ex: Retard de retour de 5 jours sur location précédente, dommages volontaires, fraude..."
                />
                <p className="text-ck-meta text-muted-foreground">
                  Le motif sera enregistré pour traçabilité et visible par tous les agents.
                </p>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowAddDialog(false)}>Annuler</Button>
              <Button onClick={handleAddBlacklist} variant="destructive" className="gap-1.5">
                <AppIcon name="blacklist" size="sm" /> Confirmer le blocage
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </PageShell>
  );
}

function BlacklistCard({ client: c, onUnblock }: { client: BlacklistedClient; onUnblock: () => void }) {
  const isCompany = c.type === "company";
  const name = isCompany ? c.companyName : `${c.firstName} ${c.lastName}`;
  const initials = isCompany
    ? (c.companyName || "").split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase()
    : `${c.firstName?.[0] ?? ""}${c.lastName?.[0] ?? ""}`.toUpperCase();

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: motionDuration("fast"), ease: MOTION_EASE }}>
      <Card className="">
        <CardContent className="p-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-danger text-sm font-bold text-danger-foreground dark:bg-danger-soft dark:text-danger">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {isCompany ? <AppIcon name="company" tone="neutral" size="sm" className="shrink-0" /> : <AppIcon name="client" tone="neutral" size="sm" className="shrink-0" />}
                <p className="h-data-1 truncate">{name}</p>
              </div>
              <p className="h-meta mt-1 flex items-center gap-1.5">
                <AppIcon name="phone" tone="neutral" size="sm" className="shrink-0" /> <span className="tabular-nums">{c.phone}</span>
              </p>
              {c.cin && (
                <p className="mt-1">
                  <span className="plate-chip">CIN : {c.cin}</span>
                </p>
              )}
              {c.city && (
                <p className="h-meta mt-1 flex items-center gap-1.5">
                  <AppIcon name="location" tone="neutral" size="sm" className="shrink-0" /> {c.city}
                </p>
              )}
            </div>
          </div>

          {/* Motif */}
          <div className="mt-3 rounded-lg bg-danger-soft p-3">
            <p className="h-eyebrow flex items-center gap-1.5 text-destructive">
              <AppIcon name="blacklist" size="sm" /> Motif du blocage
            </p>
            <p className="h-data-2 mt-1.5 font-normal text-destructive">{c.blacklistReason || "Non précisé"}</p>
            <p className="h-ref mt-1 text-destructive/80">
              Depuis le {formatDate(c.updatedAt)}
            </p>
          </div>

          {/* Compteur réservations */}
          {c._count && (
            <p className="h-meta mt-2">
              <span className="h-data-2 tabular-nums">{c._count.reservations}</span> réservation(s) historique(s)
            </p>
          )}

          {/* Action */}
          <Button
            variant="outline"
            size="sm"
            className="mt-3 w-full gap-1.5 text-success hover:bg-success/10"
            onClick={onUnblock}
          >
            <AppIcon name="unlock" size="sm" /> Débloquer ce client
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}
