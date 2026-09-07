"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  History, Search, Trash2, User, FileText, Car, CalendarCheck,
  CreditCard, Wrench, Settings, ShieldCheck, Database, Download,
  LogIn, LogOut, Plus, Pencil, Ban, CheckCircle2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { toast } from "@/lib/sonner-util";

const ACTION_ICONS: Record<string, typeof History> = {
  create: Plus,
  update: Pencil,
  delete: Trash2,
  login: LogIn,
  logout: LogOut,
  sign: ShieldCheck,
  backup: Database,
  status_change: CheckCircle2,
};

const ACTION_COLORS: Record<string, string> = {
  create: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  update: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
  delete: "bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300",
  login: "bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300",
  logout: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800/50 dark:text-zinc-400",
  sign: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  backup: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300",
  status_change: "bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300",
};

const ENTITY_ICONS: Record<string, typeof History> = {
  vehicle: Car,
  reservation: CalendarCheck,
  client: User,
  invoice: FileText,
  maintenance: Wrench,
  user: User,
  settings: Settings,
  contract: ShieldCheck,
  inspection: FileText,
};

const ACTION_LABELS: Record<string, string> = {
  create: "Création",
  update: "Modification",
  delete: "Suppression",
  login: "Connexion",
  logout: "Déconnexion",
  sign: "Signature",
  backup: "Sauvegarde",
  status_change: "Changement statut",
};

const ENTITY_LABELS: Record<string, string> = {
  vehicle: "Véhicule",
  reservation: "Réservation",
  client: "Client",
  invoice: "Facture",
  maintenance: "Maintenance",
  user: "Utilisateur",
  settings: "Paramètres",
  contract: "Contrat",
  inspection: "État des lieux",
};

interface AuditEntry {
  id: string;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  entityLabel: string | null;
  details: string | null;
  createdAt: string;
}

export function AuditView() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (actionFilter !== "all") params.set("action", actionFilter);
    if (entityFilter !== "all") params.set("entity", entityFilter);
    params.set("limit", "200");

    try {
      const res = await fetch(`/api/audit?${params.toString()}`);
      if (res.ok) {
        let data: AuditEntry[] = await res.json();
        if (search) {
          const s = search.toLowerCase();
          data = data.filter(l =>
            l.userName?.toLowerCase().includes(s) ||
            l.userEmail?.toLowerCase().includes(s) ||
            l.entityLabel?.toLowerCase().includes(s) ||
            l.details?.toLowerCase().includes(s) ||
            l.action.toLowerCase().includes(s)
          );
        }
        setLogs(data);
      }
    } finally { setLoading(false); }
  }, [search, actionFilter, entityFilter]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleClear = async () => {
    if (!confirm("Vider tout le journal d'audit ? Cette action est irréversible.")) return;
    const res = await fetch("/api/audit", { method: "DELETE" });
    if (res.ok) {
      toast.success("Journal vidé");
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Journal d'audit</h1>
          <p className="text-sm text-muted-foreground">
            Traçabilité de toutes les actions effectuées dans l'application
          </p>
        </div>
        <Button variant="outline" onClick={handleClear} className="gap-2 text-red-600 hover:bg-red-50 text-xs">
          <Trash2 className="h-3.5 w-3.5" /> Vider le journal
        </Button>
      </div>

      {/* Filtres */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Rechercher (utilisateur, entité, action)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="w-full md:w-44">
              <SelectValue placeholder="Action" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes actions</SelectItem>
              {Object.entries(ACTION_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={entityFilter} onValueChange={setEntityFilter}>
            <SelectTrigger className="w-full md:w-44">
              <SelectValue placeholder="Entité" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes entités</SelectItem>
              {Object.entries(ENTITY_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      {/* Liste */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="h-16 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <Card className="p-12 text-center">
          <History className="mx-auto mb-3 h-10 w-10 text-muted-foreground/50" />
          <p className="text-sm font-medium">Aucune entrée dans le journal</p>
          <p className="mt-1 text-xs text-muted-foreground">Les actions seront enregistrées ici automatiquement</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {logs.map((log, idx) => {
            const ActionIcon = ACTION_ICONS[log.action] || History;
            const EntityIcon = ENTITY_ICONS[log.entity] || FileText;
            const actionLabel = ACTION_LABELS[log.action] || log.action;
            const entityLabel = ENTITY_LABELS[log.entity] || log.entity;

            return (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.02, 0.5) }}
              >
                <Card className="hover:shadow-sm transition-shadow">
                  <CardContent className="flex items-center gap-3 p-3">
                    {/* Icône action */}
                    <div className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                      ACTION_COLORS[log.action] || "bg-muted text-muted-foreground"
                    )}>
                      <ActionIcon className="h-4 w-4" />
                    </div>

                    {/* Contenu */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{actionLabel}</span>
                        <Badge variant="outline" className="gap-1 text-[10px]">
                          <EntityIcon className="h-2.5 w-2.5" />
                          {entityLabel}
                        </Badge>
                        {log.entityLabel && (
                          <span className="truncate text-xs text-muted-foreground">
                            {log.entityLabel}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <User className="h-3 w-3" />
                          {log.userName || log.userEmail || "Système"}
                        </span>
                        <span>·</span>
                        <span>{formatDateTime(log.createdAt)}</span>
                        {log.details && (
                          <>
                            <span>·</span>
                            <span className="truncate italic">{log.details}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Compteur */}
      {!loading && logs.length > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          {logs.length} entrée(s) affichée(s)
        </p>
      )}
    </div>
  );
}
