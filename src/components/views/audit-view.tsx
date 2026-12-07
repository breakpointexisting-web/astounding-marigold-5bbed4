"use client";

import { useI18n } from "@/lib/i18n";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatDate, formatDateTime } from "@/lib/format";
import { toast } from "@/lib/sonner-util";

import { AppIcon, AppIconPill, type AppIconName } from "@/components/shared/app-icon";
import { PageShell } from "@/components/ui/PageShell";
import { AppHeader, PageHeaderBanner } from "@/components/shared/app-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { SectionResults, SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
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
  const { t: trUi } = useI18n();
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");

  const latestRequest = useRef(0);
  const loadData = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
    const params = new URLSearchParams();
    if (actionFilter !== "all") params.set("action", actionFilter);
    if (entityFilter !== "all") params.set("entity", entityFilter);
    params.set("limit", "200");

    try {
      const res = await fetch(`/api/audit?${params.toString()}`);
      if (!res.ok) throw new Error("Chargement indisponible");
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
        if (request === latestRequest.current) setLogs(data);
      }
    } catch {
      if (request !== latestRequest.current) return;
      setLoadError(true); } finally { if (request === latestRequest.current) setLoading(false); }
  }, [search, actionFilter, entityFilter]);

  useEffect(() => {
    const t = setTimeout(loadData, 200);
    return () => clearTimeout(t);
  }, [loadData]);

  const handleClear = async () => {
    if (!confirm(trUi("message.vider_tout_le_journal_d_audit_cette_action_est_irrever"))) return;
    const res = await fetch("/api/audit", { method: "DELETE" });
    if (res.ok) {
      toast.success(trUi("message.journal_vide"));
      loadData();
    }
  };

  const headerSubtitle = "Traçabilité de toutes les actions effectuées dans l'application";
  // Action irréversible : affordance danger (variante destructive-outline).
  // La confirmation reste le confirm() natif existant — son remplacement
  // par un Dialog est une décision « À valider » (phase 6, QA B n° 17).
  const headerActions = <Button variant="destructive-outline" onClick={handleClear} className="w-full sm:w-auto"><AppIcon name="delete" size="sm" /> {trUi("ui.vider_le_journal")}</Button>;

  return (
    <PageShell
      header={<>
        <div className="contents lg:hidden">
          <AppHeader variant="page" title={trUi("nav.audit")} subtitle={headerSubtitle} mobileActions={headerActions} className="max-lg:mt-1" />
        </div>
        <div className="hidden lg:contents">
          <PageHeaderBanner title={trUi("nav.audit")} subtitle={headerSubtitle} actions={headerActions} />
        </div>
      </>}
    >

      {/* Filtres */}
      <FilterBar>
          <div className="relative flex-1">
            <AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2" />
            <Input
              aria-label={trUi("ui.rechercher_utilisateur_entite_action")}
              placeholder={trUi("ui.rechercher_utilisateur_entite_action")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
            />
          </div>
          <Select value={actionFilter} onValueChange={setActionFilter}>
            <SelectTrigger className="w-full md:w-44" aria-label={trUi("ui.action")}>
              <SelectValue placeholder={trUi("ui.action")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{trUi("ui.toutes_actions")}</SelectItem>
              {Object.entries(ACTION_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={entityFilter} onValueChange={setEntityFilter}>
            <SelectTrigger className="w-full md:w-44" aria-label={trUi("ui.entite")}>
              <SelectValue placeholder={trUi("ui.entite")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{trUi("ui.toutes_entites")}</SelectItem>
              {Object.entries(ENTITY_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
      </FilterBar>

      {!loading && !loadError && <SectionResults label={`${logs.length} entrée${logs.length === 1 ? "" : "s"} affichée${logs.length === 1 ? "" : "s"}`}
        onReset={search || actionFilter !== "all" || entityFilter !== "all"
          ? () => { setSearch(""); setActionFilter("all"); setEntityFilter("all"); } : undefined} />}
      {/* Liste */}
      {loading ? (
        <div className="space-y-2" role="status" aria-busy="true" aria-label={trUi("ui.chargement_du_journal_d_audit")}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-card" />
          ))}
        </div>
      ) : loadError ? (
        <SectionLoadError title={trUi("ui.journal_d_audit_indisponible")} onRetry={loadData} />
      ) : logs.length === 0 ? (
        <EmptyState icon="history" title={search || actionFilter !== "all" || entityFilter !== "all" ? "Aucune entrée ne correspond" : "Aucune entrée dans le journal"} />
      ) : (
        <div className="space-y-2">
          {logs.map((log, index) => {
            const actionIcon = ACTION_ICONS[log.action] ?? "history";
            const actionTone = ACTION_TONES[log.action] ?? "neutral";
            const entityIcon = ENTITY_ICONS[log.entity] ?? "document";
            const actionLabel = ACTION_LABELS[log.action] || log.action;
            const entityLabel = ENTITY_LABELS[log.entity] || log.entity;

            return (
              <motion.div
                className="dispatch-audit-entry"
                key={log.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: motionDuration("fast"), ease: MOTION_EASE }}
              >
                {(!index || formatDate(log.createdAt) !== formatDate(logs[index - 1].createdAt)) && <h2 className="studio-day-heading">{formatDate(log.createdAt)}</h2>}
                <Card className="transition-colors hover:bg-surface-hover dark:hover:bg-surface-card">
                  <CardContent className="dispatch-audit-record flex items-center gap-3 p-3">
                    <time className="dispatch-audit-date" dateTime={log.createdAt}>{formatDateTime(log.createdAt)}</time>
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

                        {log.details && (
                          <>
                            <span className="text-text-faint">·</span>
                            <details className="studio-audit-detail"><summary>{trUi("ui.detail_de_l_evenement")}</summary><p>{log.details}</p></details>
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
    </PageShell>
  );
}
