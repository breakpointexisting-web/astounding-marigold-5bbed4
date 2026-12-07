"use client";

import { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import { localizeApiError, useI18n } from "@/lib/i18n";
import { useTheme } from "next-themes";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { UserAvatar } from "@/components/shared/user-menu";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { toast } from "@/lib/sonner-util";
import { IconTile, PeekList } from "@/components/shared/icon-tile";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";
import { TasrihLetterMapTab } from "@/components/views/tasrih-letter-map-tab";
import { TasrihDocumentsSettings } from "@/components/views/tasrih-documents-settings";

import { AppIcon } from "@/components/shared/app-icon";
import { PageShell } from "@/components/ui/PageShell";
import { AppHeader, PageHeaderBanner } from "@/components/shared/app-header";

// Rôles — tons sémantiques sobres : structure (neutre), opérations (bleu),
// fiscal (violet, tone-admin — voir « À valider » : collision avec le
// violet Réservée). L'état « inactif » est neutre (tone-neutral, phase
// couleurs) ; le rouge reste réservé au danger.
const ROLE_LABELS: Record<string, { label: string; color: string }> = {
  admin: { label: "Administrateur", color: "tone-neutral" },
  agent: { label: "Agent", color: "tone-info" },
  comptable: { label: "Comptable", color: "tone-admin" },
};

interface AgencySettings {
  name: string; address: string; city: string; phone: string; email: string;
  ice: string; ifNumber: string; patente: string; rc: string; logoUrl: string | null; tvaRate: number;
}

interface UserItem {
  id: string; email: string; name: string; role: string; agency: string;
  active: boolean; lastLoginAt: string | null; createdAt: string;
  /** Versionne l'URL de la photo de profil (/api/users/<id>/avatar?v=…). */
  updatedAt?: string | null;
}

const DESKTOP = "(min-width: 1024px)";
function observeDesktop(onChange: () => void) {
  const media = window.matchMedia(DESKTOP);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

export function SettingsView() {
  const { t: trUi } = useI18n();
  const {t}=useI18n();
  const { theme, setTheme } = useTheme();
  const desktop = useSyncExternalStore(observeDesktop, () => window.matchMedia(DESKTOP).matches, () => false);
  const headerSubtitle = "Gérez les informations de l'agence et les comptes utilisateurs";

  return (
    <PageShell
      header={<>
        <div className="contents lg:hidden">
          <AppHeader variant="page" title={trUi("nav.settings")} subtitle={headerSubtitle} className="max-lg:mt-1" />
        </div>
        <div className="hidden lg:contents">
          <PageHeaderBanner title={trUi("nav.settings")} subtitle={headerSubtitle} />
        </div>
      </>}
    >

      <Tabs defaultValue="agency" orientation={desktop ? "vertical" : "horizontal"} className="dispatch-settings-tabs">
        <TabsList aria-label={trUi("ui.sections_des_parametres")} className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit">
          <TabsTrigger value="agency" className="min-h-11 gap-1.5"><AppIcon name="company" size="sm" /> {trUi("ui.agence")}</TabsTrigger>
          <TabsTrigger value="appearance" className="min-h-11 gap-1.5"><AppIcon name="theme-light" size="sm" /> {trUi("ui.apparence")}</TabsTrigger>
          <TabsTrigger value="users" className="min-h-11 gap-1.5"><AppIcon name="clients" size="sm" /> {trUi("ui.utilisateurs")}</TabsTrigger>
          <TabsTrigger value="tasrih" className="min-h-11 gap-1.5"><AppIcon name="attention" size="sm" /> Tasrih-Saeq</TabsTrigger>
          <TabsTrigger value="backup" className="min-h-11 gap-1.5"><AppIcon name="database" size="sm" /> {trUi("ui.sauvegardes")}</TabsTrigger>
        </TabsList>

        <TabsContent value="agency">
          <AgencyTab />
        </TabsContent>
        <TabsContent value="appearance" className="studio-ledger">
          <h2>{trUi("ui.apparence_de_l_espace_de_travail")}</h2><p>{trUi("ui.ce_choix_est_enregistre_dans_votre_navigateur")}</p>
          <div className="studio-editions">{[
            { id: "midnight", name: "Midnight Showroom", detail: "Argent nacré · Citron vert" },
            { id: "signature", name: t("appearance.theme"), detail: "Papier chaud · Or discret" },
            { id: "vivid", name: "Vivid premium", detail: "Cramoisi · Bordeaux" },
          ].map(edition => <button type="button" key={edition.id} data-edition={edition.id} aria-pressed={theme === edition.id}
            onClick={() => setTheme(edition.id)}><i aria-hidden="true" /><strong>{edition.name}</strong><small>{edition.detail}</small>{theme === edition.id && <span className="studio-current-edition">{trUi("ui.selection_actuelle")}</span>}</button>)}</div>
        </TabsContent>
        <TabsContent value="users">
          <UsersTab />
        </TabsContent>
        <TabsContent value="tasrih" className="space-y-4">
          {/* Phase 3 — paramètres documents (stockage privé, durées). */}
          <TasrihDocumentsSettings />
          <TasrihLetterMapTab />
        </TabsContent>
        <TabsContent value="backup">
          <BackupTab />
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}

// ============ Onglet Agence ============
function AgencyTab() {
  const { t: trUi } = useI18n();
  const [settings, setSettings] = useState<AgencySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [retryCount, setRetryCount] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    (async () => {
      try {
        const res = await fetch("/api/settings", { signal });
        if (!res.ok) return;
        const data: AgencySettings = await res.json();
        if (!signal.aborted) setSettings(data);
      } catch {
        // An unavailable response leaves the form hidden until retry succeeds.
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [retryCount]);

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    const formData = new FormData(e.currentTarget);
    const data = Object.fromEntries(formData.entries());
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        toast.success(trUi("settings.saved"));
        setSettings(await res.json());
      } else { toast.error(trUi("message.erreur")); }
    } finally { setSaving(false); }
  };

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-busy="true" aria-label={trUi("ui.chargement_des_parametres_de_l_agence")}>
        <Skeleton className="h-52 rounded-xl" />
        <Skeleton className="h-44 rounded-xl" />
        <Skeleton className="ms-auto h-11 w-32" />
      </div>
    );
  }

  if (!settings) return <SectionLoadError title={trUi("ui.parametres_de_l_agence_indisponibles")} onRetry={() => {
    setLoading(true);
    setRetryCount(count => count + 1);
  }} />;

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">{trUi("ui.informations_generales")}</CardTitle>
          <CardDescription className="text-xs">{trUi("ui.ces_informations_apparaissent_sur_tous_les_documents_pdf")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="name">{trUi("ui.nom_de_l_agence")}</Label>
              <Input id="name" name="name" defaultValue={settings.name} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">{trUi("login.email")}</Label>
              <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" defaultValue={settings.email} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">{trUi("reservation.second_driver.phone")}</Label>
              <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" defaultValue={settings.phone} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="city">{trUi("ui.ville")}</Label>
              <Input id="city" name="city" defaultValue={settings.city} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="address">{trUi("ui.adresse_complete")}</Label>
            <Input id="address" name="address" defaultValue={settings.address} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">{trUi("ui.informations_fiscales")}</CardTitle>
          <CardDescription className="text-xs">{trUi("ui.identifiants_legaux_marocains")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2 sm:gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="ice">ICE</Label>
              <Input id="ice" name="ice" defaultValue={settings.ice} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ifNumber">IF</Label>
              <Input id="ifNumber" name="ifNumber" defaultValue={settings.ifNumber} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="patente">{trUi("ui.patente")}</Label>
              <Input id="patente" name="patente" defaultValue={settings.patente} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rc">RC</Label>
              <Input id="rc" name="rc" defaultValue={settings.rc} />
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tvaRate">{trUi("ui.taux_tva_factures_depenses_ht")}</Label>
              <p className="text-xs text-muted-foreground">{trUi("settings.vehicle_vat_note")}</p>
              <Select name="tvaRate" defaultValue={Number(settings.tvaRate).toFixed(2)}>
                <SelectTrigger id="tvaRate"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0.20">20%</SelectItem>
                  <SelectItem value="0.14">14%</SelectItem>
                  <SelectItem value="0.10">10%</SelectItem>
                  <SelectItem value="0.07">7%</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving} className="gap-2">
          {saving ? <AppIcon name="loading" size="sm" className="animate-spin" /> : <AppIcon name="save" size="sm" />}
          {saving ? trUi("settings.saving") : trUi("common.save")}
        </Button>
      </div>
    </form>
  );
}

// ============ Onglet Utilisateurs ============
function UsersTab() {
  const { t: trUi } = useI18n();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<UserItem | null>(null);

  const fetchUsers = useCallback(async (signal?: { cancelled: boolean }) => {
    try {
      const res = await fetch("/api/users");
      if (!signal?.cancelled && res.ok) setUsers(await res.json());
    } finally {
      if (!signal?.cancelled) setLoading(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    await fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    const signal = { cancelled: false };
    void fetchUsers(signal);
    return () => { signal.cancelled = true; };
  }, [fetchUsers]);

  const handleDelete = async (id: string) => {
    if (!confirm(trUi("settings.delete_user_confirm"))) return;
    const res = await fetch(`/api/users/${id}`, { method: "DELETE" });
    if (res.ok) { toast.success(trUi("settings.user_deleted")); loadData(); }
    else toast.error(trUi("message.erreur"));
  };

  const handleToggleActive = async (user: UserItem) => {
    const res = await fetch(`/api/users/${user.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !user.active }),
    });
    if (res.ok) { toast.success(trUi(user.active ? "settings.user_disabled" : "settings.user_enabled")); loadData(); }
  };

  if (loading) {
    return (
      <div className="space-y-2" role="status" aria-busy="true" aria-label={trUi("ui.chargement_des_utilisateurs")}>
        <Skeleton className="h-[76px] rounded-xl" />
        <Skeleton className="h-[76px] rounded-xl" />
        <Skeleton className="h-[76px] rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="h-subtitle">{users.length} {trUi("settings.users")}</p>
        <Button onClick={() => { setEditingUser(null); setShowForm(true); }} className="gap-2">
          <AppIcon name="add" size="sm" /> {trUi("common.add")}
        </Button>
      </div>

      <div className="space-y-2">
        {users.map((user) => {
          const role = ROLE_LABELS[user.role] || { label: user.role, color: "tone-neutral" };
          return (
            <Card key={user.id} className="transition-colors hover:bg-surface-hover dark:hover:bg-surface-card">
              <CardContent className="flex items-center gap-3 p-4">
                {/* Photo de profil si l'utilisateur en a choisi une, sinon initiales */}
                <UserAvatar
                  user={user}
                  size={40}
                  className={cn(
                    "text-sm",
                    user.active ? "bg-success/10 text-success" : "bg-surface-field text-muted-foreground"
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="h-data-1 truncate">{user.name}</p>
                    <span className={cn("status-chip h-badge", role.color)}>{user.role === "admin" ? trUi("ui.administrateur") : user.role === "agent" ? trUi("ui.agent") : user.role === "comptable" ? trUi("ui.comptable") : role.label}</span>
                    {!user.active && (
                      <span className="status-chip h-badge tone-neutral">{trUi("ui.inactif")}</span>
                    )}
                  </div>
                  <p className="h-meta mt-0.5">{user.email} · {user.agency}</p>
                  {user.lastLoginAt && (
                    <p className="h-ref mt-0.5">{trUi("ui.derniere_connexion")} {formatDate(user.lastLoginAt)}</p>
                  )}
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" onClick={() => handleToggleActive(user)} title={trUi(user.active ? "settings.disable" : "settings.enable")} aria-label={`${trUi(user.active ? "settings.disable" : "settings.enable")} \u2068${user.name}\u2069`}>
                    {user.active ? <AppIcon name="blacklist" tone="warning" size="sm" /> : <AppIcon name="success" tone="success" size="sm" />}
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => { setEditingUser(user); setShowForm(true); }} title={trUi("common.edit")} aria-label={`${trUi("common.edit")} \u2068${user.name}\u2069`}>
                    <AppIcon name="edit" size="sm" />
                  </Button>
                  <Button variant="ghost" size="icon" className="text-danger hover:bg-danger-soft dark:text-danger" onClick={() => handleDelete(user.id)} title={trUi("common.delete")} aria-label={`${trUi("common.delete")} \u2068${user.name}\u2069`}>
                    <AppIcon name="delete" size="sm" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {showForm && (
        <UserFormDialog
          user={editingUser}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); loadData(); }}
        />
      )}
    </div>
  );
}

// ============ Formulaire utilisateur ============
function UserFormDialog({ user, onClose, onSaved }: { user: UserItem | null; onClose: () => void; onSaved: () => void }) {
  const { t: trUi, lang } = useI18n();
  const [saving, setSaving] = useState(false);
  const isEdit = !!user;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSaving(true);
    const formData = new FormData(e.currentTarget);
    const data: any = Object.fromEntries(formData.entries());
    if (!data.password) delete data.password;

    try {
      const url = isEdit ? `/api/users/${user!.id}` : "/api/users";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (res.ok) {
        toast.success(trUi(isEdit ? "settings.user_updated" : "settings.user_created"));
        onSaved();
      } else {
        const err = await res.json();
        toast.error(localizeApiError(err.error, lang) || trUi("message.erreur"));
      }
    } finally { setSaving(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><AppIcon name="client-settings" size="md" /> {trUi(isEdit ? "settings.edit_user" : "settings.new_user")}</DialogTitle>
          <DialogDescription>{trUi(isEdit ? "settings.edit_user_description" : "settings.new_user_description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">{trUi("ui.nom_complet")}</Label>
            <Input id="name" name="name" required defaultValue={user?.name || ""} placeholder="Ahmed Bennani" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email">{trUi("ui.email")}</Label>
            <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" required defaultValue={user?.email || ""} placeholder="ahmed@ahmed-red-cars.ma" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="role">{trUi("ui.role")}</Label>
              <Select name="role" defaultValue={user?.role || "agent"}>
                <SelectTrigger id="role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">{trUi("ui.administrateur")}</SelectItem>
                  <SelectItem value="agent">{trUi("ui.agent")}</SelectItem>
                  <SelectItem value="comptable">{trUi("ui.comptable")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="agency">{trUi("ui.agence")}</Label>
              <Input id="agency" name="agency" defaultValue={user?.agency || "Casablanca"} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">{trUi(isEdit ? "settings.new_password" : "settings.password")}</Label>
            <Input id="password" name="password" type="password" required={!isEdit} placeholder="••••••••" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{trUi("common.cancel")}</Button>
            <Button type="submit" disabled={saving} className="gap-2">
              {saving ? <AppIcon name="loading" size="sm" className="animate-spin" /> : <AppIcon name="save" size="sm" />}
              {saving ? trUi("settings.saving") : isEdit ? trUi("common.save") : trUi("settings.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============ Onglet Sauvegardes ============
function BackupTab() {
  const { t: trUi } = useI18n();
  const [backups, setBackups] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const fetchBackups = useCallback(async (signal?: { cancelled: boolean }) => {
    try {
      const res = await fetch("/api/backup");
      if (!signal?.cancelled && res.ok) {
        const data = await res.json();
        setBackups(data.backups || []);
      }
    } catch {} finally {
      if (!signal?.cancelled) setLoading(false);
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    await fetchBackups();
  }, [fetchBackups]);

  useEffect(() => {
    const signal = { cancelled: false };
    void (async () => {
      await Promise.resolve();
      if (!signal.cancelled) await fetchBackups(signal);
    })();
    return () => { signal.cancelled = true; };
  }, [fetchBackups]);

  const handleCreateBackup = async () => {
    setCreating(true);
    try {
      const res = await fetch("/api/backup", { method: "POST" });
      if (res.ok) {
        toast.success(trUi("settings.backup_created"));
        loadData();
      } else {
        toast.error(trUi("settings.backup_error"));
      }
    } finally { setCreating(false); }
  };

  const handleDownload = (backupName: string) => {
    window.open(`/api/backup?download=${backupName}`, "_blank");
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col items-start gap-3 space-y-0 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-hover">
              <AppIcon name="database" tone="neutral" size="sm" />
            </div>
            <div>
              <CardTitle className="text-sm">{trUi("ui.sauvegardes_de_la_base_de_donnees")}</CardTitle>
              <CardDescription className="text-xs">{trUi("ui.protegez_vos_donnees_contre_les_pertes")}</CardDescription>
            </div>
          </div>
          <Button onClick={handleCreateBackup} disabled={creating} className="w-full gap-2 sm:w-auto">
            {creating ? <AppIcon name="loading" size="sm" className="animate-spin" /> : <AppIcon name="add" size="sm" />}
            {creating ? trUi("settings.backing_up") : trUi("settings.backup_now")}
          </Button>
        </CardHeader>
        <CardContent className="pt-0">
          {/* Info */}
          <div className="mb-4 rounded-lg bg-warning-bg dark:bg-warning/15 p-3">
            <div className="flex items-start gap-2">
              <AppIcon name="backup" tone="warning" size="sm" className="mt-0.5 shrink-0" />
              <div className="text-xs">
                <p className="font-medium text-warning">{trUi("ui.recommandation")}</p>
                <p className="mt-0.5 text-warning">
                  {trUi("settings.backup_advice")}
                </p>
              </div>
            </div>
          </div>

          {/* Liste des backups */}
          {loading ? (
            <div className="space-y-2" role="status" aria-busy="true" aria-label={trUi("ui.chargement_des_sauvegardes")}>
              <Skeleton className="h-[68px] rounded-lg" />
              <Skeleton className="h-[60px] rounded-lg" />
              <Skeleton className="h-[60px] rounded-lg" />
            </div>
          ) : backups.length === 0 ? (
            <EmptyState
              icon="database"
              title={trUi("ui.aucune_sauvegarde")}
              description={trUi("ui.cliquez_sur_sauvegarder_maintenant_pour_creer_la_premiere")}
            />
          ) : (
            <PeekList items={backups}>
              {(backup) => (
                <div className="flex items-center gap-3 rounded-lg p-3 hover:bg-surface-card-hover transition-colors">
                  <IconTile name="database" tone="neutral" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium font-mono text-ink">{backup.date}</p>
                    <p className="text-xs text-muted-foreground">
                      {backup.sizeLabel} · {new Date(backup.created).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs"
                    onClick={() => handleDownload(backup.name)}
                  >
                    <AppIcon name="download" size="sm" /> {trUi("ui.telecharger")}
                  </Button>
                </div>
              )}
            </PeekList>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
