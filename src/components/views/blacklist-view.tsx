"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Ban,
  UserCheck,
  Phone,
  Mail,
  MapPin,
  Building2,
  User,
  Search,
  ShieldAlert,
  Unlock,
  Pencil,
  X,
  Calendar,
  FileText,
} from "lucide-react";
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
  const [clients, setClients] = useState<BlacklistedClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [allClients, setAllClients] = useState<BlacklistedClient[]>([]);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [selectedClient, setSelectedClient] = useState<BlacklistedClient | null>(null);
  const [addReason, setAddReason] = useState("");
  const [addClientId, setAddClientId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [blRes, allRes] = await Promise.all([
        fetch("/api/clients/blacklisted"),
        fetch("/api/clients"),
      ]);
      if (blRes.ok) {
        let data: BlacklistedClient[] = await blRes.json();
        if (search) {
          const s = search.toLowerCase();
          data = data.filter(c =>
            c.firstName.toLowerCase().includes(s) ||
            c.lastName.toLowerCase().includes(s) ||
            c.companyName?.toLowerCase().includes(s) ||
            c.cin?.toLowerCase().includes(s) ||
            c.phone.includes(s)
          );
        }
        setClients(data);
      }
      if (allRes.ok) {
        const all: BlacklistedClient[] = await allRes.json();
        setAllClients(all.filter(c => !c.blacklisted));
      }
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleUnblock = async (client: BlacklistedClient) => {
    if (!confirm(`Débloquer ${client.firstName} ${client.lastName} ?`)) return;
    const res = await fetch(`/api/clients/${client.id}/blacklist`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blacklisted: false }),
    });
    if (res.ok) {
      toast.success("Client débloqué");
      loadData();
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
    const res = await fetch(`/api/clients/${addClientId}/blacklist`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blacklisted: true, reason: addReason }),
    });
    if (res.ok) {
      toast.success("Client ajouté à la liste noire");
      setShowAddDialog(false);
      setAddReason("");
      setAddClientId("");
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Ban className="h-6 w-6 text-red-500" />
            Liste noire
          </h1>
          <p className="text-sm text-muted-foreground">
            {clients.length} client(s) sur liste noire · Bloque toute nouvelle réservation
          </p>
        </div>
        <Button
          onClick={() => setShowAddDialog(true)}
          className="gap-2 bg-red-600 hover:bg-red-700 shadow-md shadow-red-600/25"
        >
          <Ban className="h-4 w-4" /> Ajouter à la liste noire
        </Button>
      </div>

      {/* Alerte */}
      <Card className="border-red-200 bg-red-50/50 dark:border-red-900 dark:bg-red-950/20">
        <CardContent className="flex items-start gap-3 p-4">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <p className="text-sm font-semibold text-red-900 dark:text-red-100">
              Les clients sur liste noire ne peuvent pas effectuer de nouvelles réservations
            </p>
            <p className="mt-1 text-xs text-red-700 dark:text-red-300">
              Le motif du blacklist est enregistré pour traçabilité. Le déblocage est possible à tout moment avec confirmation.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Recherche */}
      <Card className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Rechercher dans la liste noire (nom, CIN, téléphone)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </Card>

      {/* Liste */}
      {loading ? (
        <div className="grid gap-3 grid-cols-1 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="h-40 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : clients.length === 0 ? (
        <Card className="p-12 text-center">
          <UserCheck className="mx-auto mb-3 h-10 w-10 text-emerald-500/50" />
          <p className="text-sm font-medium">Aucun client sur liste noire</p>
          <p className="mt-1 text-xs text-muted-foreground">Tous les clients sont en règle</p>
        </Card>
      ) : (
        <div className="grid gap-3 grid-cols-1 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                <Ban className="h-5 w-5 text-red-500" /> Ajouter à la liste noire
              </DialogTitle>
              <DialogDescription>
                Le client sélectionné ne pourra plus effectuer de réservations tant qu'il reste sur la liste noire.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="client">Client à bloquer *</Label>
                <Select value={addClientId} onValueChange={setAddClientId}>
                  <SelectTrigger><SelectValue placeholder="Sélectionner un client..." /></SelectTrigger>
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
                <p className="text-[11px] text-muted-foreground">
                  Le motif sera enregistré pour traçabilité et visible par tous les agents.
                </p>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setShowAddDialog(false)}>Annuler</Button>
              <Button onClick={handleAddBlacklist} className="gap-1.5 bg-red-600 hover:bg-red-700">
                <Ban className="h-3.5 w-3.5" /> Confirmer le blocage
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function BlacklistCard({ client: c, onUnblock }: { client: BlacklistedClient; onUnblock: () => void }) {
  const isCompany = c.type === "company";
  const name = isCompany ? c.companyName : `${c.firstName} ${c.lastName}`;
  const initials = isCompany
    ? (c.companyName || "").split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase()
    : `${c.firstName[0]}${c.lastName[0]}`.toUpperCase();

  return (
    <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="border-red-200 dark:border-red-900/50">
        <CardContent className="p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-500 text-sm font-bold text-white">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                {isCompany ? <Building2 className="h-3.5 w-3.5 text-muted-foreground" /> : <User className="h-3.5 w-3.5 text-muted-foreground" />}
                <p className="truncate text-sm font-semibold">{name}</p>
              </div>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <Phone className="h-3 w-3" /> {c.phone}
              </p>
              {c.cin && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  CIN : {c.cin}
                </p>
              )}
              {c.city && (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" /> {c.city}
                </p>
              )}
            </div>
          </div>

          {/* Motif */}
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50/50 p-3 dark:border-red-900 dark:bg-red-950/20">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-300">
              <Ban className="h-3 w-3" /> Motif du blocage
            </p>
            <p className="mt-1 text-xs text-red-900 dark:text-red-100">{c.blacklistReason || "Non précisé"}</p>
            <p className="mt-1 text-[10px] text-red-600/70 dark:text-red-400/70">
              Depuis le {formatDate(c.updatedAt)}
            </p>
          </div>

          {/* Compteur réservations */}
          {c._count && (
            <p className="mt-2 text-xs text-muted-foreground">
              {c._count.reservations} réservation(s) historique(s)
            </p>
          )}

          {/* Action */}
          <Button
            variant="outline"
            size="sm"
            className="mt-3 w-full gap-1.5 border-emerald-300 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-400"
            onClick={onUnblock}
          >
            <Unlock className="h-3.5 w-3.5" /> Débloquer ce client
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}
