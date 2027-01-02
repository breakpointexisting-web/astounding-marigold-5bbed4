"use client";

import { useI18n } from "@/lib/i18n";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormSection } from "@/components/ui/form-section";
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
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
  const { t: trUi } = useI18n();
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
    if (!confirm(trUi("action.unblock_client").replace("{name}", `\u2068${client.firstName} ${client.lastName}\u2069`))) return;
    try {
      const res = await fetch(`/api/clients/${client.id}/blacklist`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blacklisted: false }),
      });
      if (!res.ok) throw new Error();
      toast.success(trUi("message.client_debloque"));
      loadData();
    } catch {
      toast.error(trUi("message.impossible_de_debloquer_ce_client"));
    }
  };

  const handleAddBlacklist = async () => {
    if (!addClientId) {
      toast.error(trUi("message.selectionnez_un_client"));
      return;
    }
    if (!addReason.trim()) {
      toast.error(trUi("message.veuillez_indiquer_le_motif_du_blacklist"));
      return;
    }
    try {
      const res = await fetch(`/api/clients/${addClientId}/blacklist`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blacklisted: true, reason: addReason }),
      });
      if (!res.ok) throw new Error();
      toast.success(trUi("message.client_ajoute_a_la_liste_noire"));
      setShowAddDialog(false);
      setAddReason("");
      setAddClientId("");
      loadData();
    } catch {
      toast.error(trUi("message.impossible_d_ajouter_ce_client_a_la_liste_noire"));
    }
  };

  const headerTitle = <span className="flex items-center gap-2"><AppIcon name="blacklist" tone="danger" size="md" /> {trUi("nav.blacklist")}</span>;
  const headerSubtitle = <><span className="font-medium text-text-body tabular-nums">{loading || loadError ? "—" : records.length} clients</span> sur liste noire · Bloque toute nouvelle réservation</>;
  const headerActions = <Button onClick={() => setShowAddDialog(true)} className="w-full sm:w-auto" variant="brand"><AppIcon name="blacklist" size="sm" /> {trUi("ui.ajouter_a_la_liste_noire")}</Button>;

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
              {trUi("ui.les_clients_sur_liste_noire_ne_peuvent_pas_effectuer_de_nouv")}
            </p>
            <p className="h-meta mt-1 text-destructive/90">
              {trUi("ui.le_motif_du_blacklist_est_enregistre_pour_tracabilite_le_deb")}
            </p>
          </div>
        </CardContent>
      </div>

      {/* Recherche */}
      <FilterBar contentClassName="block">
        <div className="relative">
          <AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2" />
          <Input
            aria-label={trUi("ui.rechercher_dans_la_liste_noire_nom_cin_telephone")}
            placeholder={trUi("ui.rechercher_dans_la_liste_noire_nom_cin_telephone")}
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
        <SectionLoadError title={trUi("ui.liste_noire_indisponible")} onRetry={loadData} />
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
          <DialogContent layout="sections" className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AppIcon name="blacklist" tone="danger" size="md" /> {trUi("ui.ajouter_a_la_liste_noire")}
              </DialogTitle>
              <DialogDescription>
                {trUi("ui.le_client_selectionne_ne_pourra_plus_effectuer_de_reservatio")}
              </DialogDescription>
            </DialogHeader>

            <DialogBody className="space-y-4">
          <FormSection icon="blacklist" title={{ fr: "Liste noire", ar: "القائمة السوداء" }}>
              <div className="space-y-1.5">
                <Label htmlFor="client">{trUi("ui.client_a_bloquer")}</Label>
                <Select value={addClientId} onValueChange={setAddClientId}>
                  <SelectTrigger id="client"><SelectValue placeholder={trUi("ui.selectionner_un_client")} /></SelectTrigger>
                  <SelectContent>
                    {allClients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.companyName || `${c.firstName} ${c.lastName}`} {c.cin ? `· CIN ${c.cin}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {allClients.length === 0 && (
                  <p className="text-xs text-muted-foreground">{trUi("ui.tous_les_clients_sont_deja_sur_liste_noire")}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reason">{trUi("ui.motif_du_blacklist_e8ac68")}</Label>
                <Textarea
                  id="reason"
                  value={addReason}
                  onChange={(e) => setAddReason(e.target.value)}
                  rows={4}
                  placeholder="Ex: Retard de retour de 5 jours sur location précédente, dommages volontaires, fraude..."
                />
                <p className="text-ck-meta text-muted-foreground">
                  {trUi("ui.le_motif_sera_enregistre_pour_tracabilite_et_visible_par_tou")}
                </p>
              </div>
              </FormSection>
          </DialogBody>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowAddDialog(false)}>{trUi("common.cancel")}</Button>
              <Button onClick={handleAddBlacklist} variant="destructive" className="gap-1.5">
                <AppIcon name="blacklist" size="sm" /> {trUi("ui.confirmer_le_blocage")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </PageShell>
  );
}

function BlacklistCard({ client: c, onUnblock }: { client: BlacklistedClient; onUnblock: () => void }) {
  const { t: trUi } = useI18n();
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
                  <span className="plate-chip">{trUi("ui.cin")} {c.cin}</span>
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
              <AppIcon name="blacklist" size="sm" /> {trUi("ui.motif_du_blocage")}
            </p>
            <p className="h-data-2 mt-1.5 font-normal text-destructive">{c.blacklistReason || "Non précisé"}</p>
            <p className="h-ref mt-1 text-destructive/80">
              {trUi("ui.depuis_le")} {formatDate(c.updatedAt)}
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
            <AppIcon name="unlock" size="sm" /> {trUi("ui.debloquer_ce_client")}
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}
