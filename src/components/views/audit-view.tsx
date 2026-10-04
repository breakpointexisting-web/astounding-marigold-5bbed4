"use client";

import { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";
import { toast } from "@/lib/sonner-util";

import { AppIcon, AppIconPill, type AppIconName } from "@/components/shared/app-icon";
import type { IconTone } from "@/lib/icon-tokens";
const ACTION_ICONS: Record<string, AppIconName> = {
  create: "add",
  update: "edit",
  delete: "delete",
  login: "login",
  logout: "logout",
  sign: "signature",
  backup: "database",
  status_change: "success",
  // Phase 3 — consultation d'une pièce sensible (URL signée 60 s).
  view: "view",
};

// Ton sémantique de l'action — aucune couleur n'est écrite ici,
// les valeurs vivent dans src/lib/icon-tokens.ts.
const ACTION_TONES: Record<string, IconTone> = {
  create: "success",
  update: "info",
  delete: "danger",
  login: "brand",
  logout: "neutral",
  sign: "warning",
  backup: "info",
  status_change: "warning",
  view: "info",
};

const ENTITY_ICONS: Record<string, AppIconName> = {
  vehicle: "vehicle",
  reservation: "reservation",
  client: "client",
  invoice: "invoice",
  maintenance: "maintenance",
  user: "client",
  settings: "settings",
  contract: "security",
  inspection: "checklist",
  // Phase 3 — pièce du module Tasrih (id + kind uniquement dans le détail).
  tasrih_document: "document",
  tasrih_pre_declaration: "security",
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
  view: "Consultation",
  export: "Export",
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
  // Phase 3 — le détail ne contient jamais de nom de fichier ni de numéro
  // de pièce : uniquement action, id du document, kind, dossier, utilisateur.
  tasrih_document: "Document Tasrih",
  tasrih_pre_declaration: "Déclaration préalable",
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
          <h1 className="h-title">Journal d'audit</h1>
          <p className="h-subtitle">
            Traçabilité de toutes les actions effectuées dans l'application
          </p>
        </div>
        <Button variant="destructive-outline" onClick={handleClear} className="gap-2 text-xs">
          <AppIcon name="delete" size="sm" /> Vider le journal
        </Button>
      </div>

      {/* Filtres */}
      <Card className="p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Rechercher (utilisateur, entité, action)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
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
          <AppIcon name="history" tone="neutral" size="xl" className="mx-auto mb-3" />
          <p className="text-sm font-medium">Aucune entrée dans le journal</p>
          <p className="mt-1 text-xs text-muted-foreground">Les actions seront enregistrées ici automatiquement</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {logs.map((log, idx) => {
            const actionIcon = ACTION_ICONS[log.action] ?? "history";
            const actionTone = ACTION_TONES[log.action] ?? "neutral";
            const entityIcon = ENTITY_ICONS[log.entity] ?? "document";
            const actionLabel = ACTION_LABELS[log.action] || log.action;
            const entityLabel = ENTITY_LABELS[log.entity] || log.entity;

            return (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.02, 0.5) }}
              >
                <Card className="transition-colors hover:bg-surface-hover dark:hover:bg-muted/30">
                  <CardContent className="flex items-center gap-3 p-3">
                    {/* Icône action */}
                    <AppIconPill name={actionIcon} tone={actionTone} pill="sm" size="sm" />

                    {/* Contenu */}
                    <div className="min-w-0 flex-1">
                      {/* N2 action · N5 entité · N4 libellé */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="h-data-2">{actionLabel}</span>
                        <span className="status-chip h-badge tone-neutral">
                          <AppIcon name={entityIcon} size="sm" />
                          {entityLabel}
                        </span>
                        {log.entityLabel && (
                          <span className="h-meta truncate">
                            {log.entityLabel}
                          </span>
                        )}
                      </div>
                      {/* N4/N6 — qui, quand, détail */}
                      <div className="h-meta mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span className="flex items-center gap-1">
                          <AppIcon name="client" tone="neutral" size="sm" className="shrink-0" />
                          {log.userName || log.userEmail || "Système"}
                        </span>
                        <span className="text-n400">·</span>
                        <span className="tabular-nums">{formatDateTime(log.createdAt)}</span>
                        {log.details && (
                          <>
                            <span className="text-n400">·</span>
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
        <p className="h-ref text-center">
          {logs.length} entrée(s) affichée(s)
        </p>
      )}
    </div>
  );
}
