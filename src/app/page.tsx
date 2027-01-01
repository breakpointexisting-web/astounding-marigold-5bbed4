"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/sonner";
import { UserMenu, postLogout, type MenuUser } from "@/components/shared/user-menu";
import { isCockpitTab, SEARCH_DESTINATION, type CockpitDestination, type CockpitTab as Tab } from "@/components/cockpit/cockpit-app";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { CockpitLive } from "@/components/cockpit/cockpit-live";
import { FleetManagementView } from "@/components/views/fleet-management-view";
import { ReservationsView } from "@/components/views/reservations-view";
import { MaintenanceView } from "@/components/views/maintenance-view";
import { ClientsView } from "@/components/views/clients-view";
import { InvoicesView } from "@/components/views/invoices-view";
import { BlacklistView } from "@/components/views/blacklist-view";
import { SettingsView } from "@/components/views/settings-view";
import { CalendarView } from "@/components/views/calendar-view";
import { AVAILABILITY_MODULES, type AvailabilityDates } from "@/lib/rental-availability";
import { AuditView } from "@/components/views/audit-view";
import { InfractionsView } from "@/components/views/infractions-view";
import { TasrihView } from "@/components/views/tasrih-view";
import { SinistresView } from "@/components/views/sinistres-view";
import { PERMISSIONS, type Role } from "@/lib/permissions";
import type { SearchIndexEntry } from "@/lib/cockpit/dashboard-types";
import { MOBILE_SHELL_QUERY } from "@/lib/mobile-shell";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";

type Session =
  | { state: "pending" | "unavailable" | "expired" | "forbidden" }
  | { state: "ready"; user: MenuUser };

/* ------------------------------------------------------------------
   COQUE UNIQUE — phase 4, étape 13 (migration de coque finale)
   --------------------------------------------------------------
   TOUS les onglets sont rendus par la coque cockpit (`CockpitLive` /
   `ck-shell`) : le retour anticipé `if (effectiveTab === "dashboard")`
   et tout le chemin de rendu legacy (barre latérale `AppShellSidebar`,
   barre du haut + recherche globale, barre de navigation mobile et son
   menu « + ») sont supprimés. La navigation, les badges et les groupes
   vivent dans la coque cockpit ; les vues ne changent pas (mêmes props,
   mêmes intentions de création / de recherche).
   ------------------------------------------------------------------ */

export default function Home() {
  const { lang } = useI18n();
  const [session, setSession] = useState<Session>({ state: "pending" });
  const [attempt, setAttempt] = useState(0);
  const router = useRouter();
  const onAccessDenied = useCallback((status: 401 | 403) => {
    setSession({ state: status === 401 ? "expired" : "forbidden" });
    if (status === 401) router.replace("/login");
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      try {
        const res = await fetch("/api/auth/me", { signal, credentials: "include", cache: "no-store" });
        if (signal.aborted) return;
        if (res.status === 401 || res.status === 403) return onAccessDenied(res.status);
        if (!res.ok) throw new Error("Session indisponible");
        const { user } = await res.json();
        if (signal.aborted) return;
        if (!user?.id || !Object.hasOwn(PERMISSIONS, user.role)) return onAccessDenied(403);
        setSession({ state: "ready", user });
      } catch {
        if (!signal.aborted) setSession({ state: "unavailable" });
      }
    })();
    return () => controller.abort();
  }, [attempt, onAccessDenied]);

  if (session.state !== "ready") {
    const fr = lang === "fr";
    const message = {
      pending: fr ? "Vérification de la session…" : "جارٍ التحقق من الجلسة…",
      unavailable: fr ? "Impossible de vérifier votre session." : "تعذّر التحقق من جلستك.",
      expired: fr ? "Votre session a expiré." : "انتهت صلاحية جلستك.",
      forbidden: fr ? "Vous n’avez pas accès à ce tableau de bord." : "لا تملك صلاحية عرض لوحة التحكم.",
    }[session.state];
    return (
      <main id="contenu-principal" tabIndex={-1} className="grid min-h-dvh place-content-center gap-4 px-4 text-center" dir={fr ? "ltr" : "rtl"}>
        <p role="status">{message}</p>
        {session.state === "unavailable" && <Button variant="outline" onClick={() => { setSession({ state: "pending" }); setAttempt(n => n + 1); }}>{fr ? "Réessayer" : "إعادة المحاولة"}</Button>}
        {(session.state === "expired" || session.state === "forbidden") && <a className="underline underline-offset-4" href="/login">{fr ? "Se connecter" : "تسجيل الدخول"}</a>}
      </main>
    );
  }

  const { user } = session;
  return <AuthenticatedHome key={JSON.stringify([user.id, user.role, user.agency])} user={user} onAccessDenied={onAccessDenied}
    onUserChange={updated => setSession(prev => prev.state === "ready" && prev.user.id === updated.id
      ? { state: "ready", user: { ...prev.user, name: updated.name, email: updated.email, updatedAt: updated.updatedAt } }
      : prev)} />;
}

function AuthenticatedHome({ user, onUserChange, onAccessDenied }: {
  user: MenuUser; onUserChange: (user: MenuUser) => void; onAccessDenied: (status: 401 | 403) => void;
}) {
  const { t } = useI18n();
  const { canView, canEdit, canDelete } = PERMISSIONS[user.role as Role];
  const canCreateReservation = canView.includes("reservations") && canEdit.includes("reservations");
  const canCreateVehicle = canView.includes("vehicles") && canEdit.includes("vehicles");
  const canScheduleMaintenance = canView.includes("maintenance") && canEdit.includes("maintenance");
  const canUseQuickAdd = canCreateReservation || canCreateVehicle;
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  const effectiveTab = canView.includes(activeTab) ? activeTab : "dashboard";
  // Lien profond « ?tab=clients&client=<id> » : utilisé par les écrans qui
  // renvoient vers une fiche à corriger (ex. GSM invalide dans la
  // déclaration préalable). Lu une seule fois, au montage.
  const [deepLinkReservationId, setDeepLinkReservationId] = useState<string | null>(null);
  const [deepLinkClientId, setDeepLinkClientId] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Appliqué après le montage : l'URL n'est lue que côté navigateur,
      // donc aucun écart d'hydratation avec le rendu serveur.
      await Promise.resolve();
      if (cancelled || typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      if (!tab || !isCockpitTab(tab) || !canView.includes(tab)) return;
      setActiveTab(tab);
      if (tab === "reservations") setDeepLinkReservationId(params.get("reservation"));
      if (tab === "clients") setDeepLinkClientId(params.get("client"));
    })();
    return () => { cancelled = true; };
  }, [canView]);
  // Résultat choisi dans la palette ⌘K de la coque : la section cible
  // s'ouvre avec sa propre recherche pré-remplie (immatriculation, référence…).
  // `nonce` force la ré-application même si on choisit deux fois le même terme.
  const [searchFocus, setSearchFocus] = useState<{ tab: Tab; query: string; nonce: number } | null>(null);
  const [fleetMaintenanceVehicle, setFleetMaintenanceVehicle] = useState<string>();
  const [fleetReservationIntent, setFleetReservationIntent] = useState<{ vehicleId: string; nonce: number; dates?: AvailabilityDates } | null>(null);
  const [reservationCreateIntent, setReservationCreateIntent] = useState<{ nonce: number } | null>(null);
  // « + » central de la barre de navigation inférieure (mobile) : il n'ouvre
  // plus directement Réservations, il propose un choix (réservation / véhicule).
  // Chaque choix ouvre le formulaire EXISTANT de sa section grâce à une
  // intention appliquée au montage de la vue — même mécanisme que
  // `fleetReservationIntent`, aucun formulaire n'est dupliqué.
  // (Restauration, audit pertes §4.4 — report de l'ancien page.tsx.)
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const quickAddTriggerRef = useRef<HTMLButtonElement>(null);
  const quickAddMenuRef = useRef<HTMLDivElement>(null);
  const quickAddFirstActionRef = useRef<HTMLButtonElement>(null);
  const [vehicleCreateIntent, setVehicleCreateIntent] = useState<{ nonce: number } | null>(null);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_SHELL_QUERY);
    const close = () => { if (media.matches) setQuickAddOpen(false); };
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, []);

  // Menu compact du « + » : fermeture au toucher extérieur et à Échap.
  // L'ouverture place le focus sur la première action ; les flèches du clavier
  // permettent de passer d'une action à l'autre sans enfermer le focus.
  // (Restauration, audit pertes §4.4 — report de l'ancien page.tsx.)
  useEffect(() => {
    if (!quickAddOpen) return;

    const getMenuItems = () => Array.from(
      quickAddMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
    );
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (quickAddMenuRef.current?.contains(target) || quickAddTriggerRef.current?.contains(target))
      ) return;
      setQuickAddOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setQuickAddOpen(false);
        quickAddTriggerRef.current?.focus({ preventScroll: true });
        return;
      }

      if (!(event.target instanceof Node) || !quickAddMenuRef.current?.contains(event.target)) return;
      const items = getMenuItems();
      if (!items.length) return;
      const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
      let nextIndex: number | null = null;
      if (event.key === "ArrowDown") nextIndex = (currentIndex + 1 + items.length) % items.length;
      if (event.key === "ArrowUp") nextIndex = (currentIndex - 1 + items.length) % items.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = items.length - 1;
      if (nextIndex !== null) {
        event.preventDefault();
        items[nextIndex]?.focus();
      }
    };
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (quickAddMenuRef.current?.contains(target) || quickAddTriggerRef.current?.contains(target))
      ) return;
      setQuickAddOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("focusin", onFocusIn);
    window.addEventListener("keydown", onKeyDown);
    const focusFrame = window.requestAnimationFrame(() => {
      (quickAddFirstActionRef.current ?? getMenuItems()[0])?.focus({ preventScroll: true });
    });

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("focusin", onFocusIn);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [quickAddOpen]);

  const [cockpitDestination, setCockpitDestination] = useState<CockpitDestination>();

  const handleNavigate = (tab: Tab, destination?: CockpitDestination) => {
    if (!canView.includes(tab)) return;
    setSearchFocus(null);
    setCockpitDestination(destination);
    setFleetMaintenanceVehicle(undefined);
    setActiveTab(tab);
    setQuickAddOpen(false);
  };

  const createReservationForVehicle = (vehicleId: string, dates?: AvailabilityDates) => {
    if (!canCreateReservation || !canView.includes("vehicles") || !vehicleId) return;
    setReservationCreateIntent(null);
    setFleetReservationIntent({ vehicleId, dates, nonce: Date.now() });
    handleNavigate("reservations");
  };

  const scheduleMaintenanceForVehicle = (vehicleId: string) => {
    if (!canScheduleMaintenance || !vehicleId) return;
    handleNavigate("maintenance");
    setFleetMaintenanceVehicle(vehicleId);
  };

  const openReservationForm = () => {
    if (!canCreateReservation) return;
    setFleetReservationIntent(null);
    setReservationCreateIntent({ nonce: Date.now() });
    handleNavigate("reservations");
  };

  const openVehicleForm = () => {
    if (!canCreateVehicle) return;
    setVehicleCreateIntent({ nonce: Date.now() });
    handleNavigate("vehicles");
  };

  // Déconnexion réelle : POST /api/auth/logout puis retour à /login via le
  // routeur (jamais de rechargement complet — l'état de coque survit).
  const signedOut = useCallback(() => onAccessDenied(401), [onAccessDenied]);
  const handleSignOut = useCallback(async () => {
    await postLogout();
    signedOut();
  }, [signedOut]);

  const handleCockpitSearchSelect = (entry: SearchIndexEntry) => {
    const tab = SEARCH_DESTINATION[entry.kind];
    if (!canView.includes(tab)) return;
    setCockpitDestination(undefined);
    setSearchFocus({ tab, query: entry.kind === "reservation" ? entry.label : entry.plate ?? entry.label, nonce: Date.now() });
    setActiveTab(tab);
    setQuickAddOpen(false);
  };

  // Barre de navigation inférieure mobile — report de l'ancien page.tsx
  // (restauration, audit pertes §4.4), tokens legacy traduits vers les
  // équivalents canoniques (phase2-tokens §9.4 ; correction Phase 4 :
  // l'ancien muted → `text-ck-muted`, jamais `text-muted`).
  const renderBottomNavItem = (tab: Tab, labelKey: string, icon: AppIconName) => {
    if (!canView.includes(tab)) {
      // Garde la place fixe sans afficher une destination interdite au rôle.
      return <span key={`${tab}-empty`} aria-hidden="true" className="min-h-11 min-w-0" />;
    }

    const isActive = effectiveTab === tab;
    const label = t(labelKey);
    return (
      <button
        key={tab}
        type="button"
        onClick={() => handleNavigate(tab)}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "flex min-h-11 min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-brand",
          isActive ? "text-ds-brand" : "text-ds-muted",
        )}
      >
        <AppIcon name={icon} size="md" tone={isActive ? "brand" : "neutral"} hoverTone="brand" />
        <span
          className={cn(
            // `bottom-nav-label` : étiquette fonctionnelle de la rangée du bas
            // — seul palier « petit » (12/16) autorisé sur mobile, cf. le bloc
            // « SYSTÈME MOBILE MATERIAL / APPLE » de globals.css.
            // Césure par traits d'union (pas de coupure arbitraire :
            // « Réservation / s », phase 6 QA A n° 8) ; `break-words` ne
            // coupe qu'en dernier recours si le mot déborde encore.
            "bottom-nav-label max-w-full break-words hyphens-auto text-[length:var(--type-label-size)] leading-tight",
            isActive ? "font-semibold" : "font-medium",
          )}
        >
          {label}
        </span>
      </button>
    );
  };

  const renderTab = (tab: Tab) => (
    <>
      {tab === "vehicles" && <FleetManagementView canDelete={canDelete} initialVehicleId={cockpitDestination?.kind === "vehicle" ? cockpitDestination.id : undefined} initialStatus={cockpitDestination?.kind === "fleet-status" ? cockpitDestination.status : undefined} initialSearch={searchFocus?.tab === "vehicles" ? searchFocus : undefined} onCreateReservation={canCreateReservation ? createReservationForVehicle : undefined} onOpenReservation={canView.includes("reservations") ? id => handleNavigate("reservations", { kind: "reservation", id }) : undefined} onScheduleMaintenance={canScheduleMaintenance ? scheduleMaintenanceForVehicle : undefined} createFormIntent={vehicleCreateIntent} onCreateFormIntentHandled={() => setVehicleCreateIntent(null)} />}
      {tab === "reservations" && <ReservationsView canDelete={canDelete} canCheckAvailability={AVAILABILITY_MODULES.every(module => canView.includes(module))} onOpenInvoice={canEdit.includes("invoices") ? id => handleNavigate("invoices", { kind: "invoice", id }) : undefined} initialReservationId={cockpitDestination?.kind === "reservation" ? cockpitDestination.id : deepLinkReservationId ?? undefined} initialSearch={searchFocus?.tab === "reservations" ? searchFocus : undefined} createForVehicle={fleetReservationIntent} onCreateForVehicleHandled={() => setFleetReservationIntent(null)} createFormIntent={reservationCreateIntent} onCreateFormIntentHandled={() => setReservationCreateIntent(null)} />}
      {tab === "tasrih" && <TasrihView canViewReservations={canView.includes("reservations")} />}
      {tab === "calendar" && <CalendarView availability={cockpitDestination?.kind === "calendar-availability" ? cockpitDestination.dates : undefined} onReserve={canCreateReservation && canView.includes("vehicles") ? createReservationForVehicle : undefined} onOpenReservation={canView.includes("reservations") ? id => handleNavigate("reservations", { kind: "reservation", id }) : undefined} />}
      {tab === "maintenance" && <MaintenanceView createForVehicle={fleetMaintenanceVehicle} />}
      {tab === "sinistres" && <SinistresView initialId={cockpitDestination?.kind==="claim"?cockpitDestination.id:undefined} />}
      {tab === "clients" && <ClientsView focusClientId={deepLinkClientId} initialSearch={searchFocus?.tab === "clients" ? searchFocus : undefined} />}
      {tab === "invoices" && <InvoicesView canDelete={canDelete} key={cockpitDestination?.kind === "collections" ? cockpitDestination.scope : "all-invoices"} initialCollection={cockpitDestination?.kind === "collections" ? cockpitDestination.scope : undefined} initialInvoiceId={cockpitDestination?.kind === "invoice" ? cockpitDestination.id : undefined} initialSearch={searchFocus?.tab === "invoices" ? searchFocus : undefined} />}
      {tab === "blacklist" && <BlacklistView />}
      {tab === "settings" && <SettingsView userId={user.id} />}
      {tab === "audit" && <AuditView />}
      {tab === "infractions" && <InfractionsView onNavigate={handleNavigate} />}
    </>
  );

  const mobileNavigation = (
      <nav
        aria-label={t("nav.mobile")}
        className={cn(
          "dispatch-mobile-dock bottom-nav-safe relative z-40 shrink-0 bg-ds-surface lg:hidden grid min-h-16 grid-cols-5 items-stretch gap-0 px-1 pt-[5px]",
          quickAddOpen && "z-[60]",
        )}
      >
        {renderBottomNavItem("dashboard", "nav.dashboard", "dashboard")}
        {renderBottomNavItem("vehicles", "nav.fleet", "fleet")}

        {/* Le bouton reste flottant et rond ; son libellé demeure visible
            sous l'icône, y compris lorsque le menu est ouvert. */}
        {canUseQuickAdd ? (
          <button
            ref={quickAddTriggerRef}
            type="button"
            onClick={() => setQuickAddOpen((open) => !open)}
            aria-label={quickAddOpen ? t("common.close") : t("quickadd.trigger")}
            aria-haspopup="menu"
            aria-expanded={quickAddOpen}
            aria-controls={quickAddOpen ? "quick-add-menu" : undefined}
            className="flex min-h-11 min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-brand"
          >
            <span className="dispatch-quick-action relative -top-1.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ds-brand text-white transition-colors hover:bg-ds-brand-hover">
              <AppIcon name={quickAddOpen ? "close" : "add"} size="lg" tone="current" />
            </span>
            <span className="max-w-full break-words hyphens-auto text-[length:var(--type-label-size)] leading-tight text-ds-muted">
              {quickAddOpen ? t("common.close") : t("quickadd.trigger")}
            </span>
          </button>
        ) : (
          <span aria-hidden="true" className="min-h-11 min-w-0" />
        )}

        {renderBottomNavItem("reservations", "nav.reservations", "reservation")}
        {renderBottomNavItem("clients", "nav.clients", "clients")}

        {/* Menu compact, ancré juste au-dessus de la barre ; il reste dans
            l'écran et s'adapte à la hauteur du téléphone et au texte agrandi. */}
        <AnimatePresence initial={false}>
          {quickAddOpen && (
            <motion.div
              ref={quickAddMenuRef}
              key="quick-add-menu"
              id="quick-add-menu"
              role="menu"
              aria-label={t("quickadd.title")}
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: motionDuration("base"), ease: MOTION_EASE }}
              className="absolute bottom-[calc(100%+0.75rem)] left-1/2 z-10 max-h-[calc(100dvh-8rem)] w-[calc(100vw-1.5rem)] max-w-[19rem] -translate-x-1/2 overflow-y-auto overscroll-contain rounded-ds-card border border-ds-line bg-ds-surface p-3 shadow-ds-hover lg:hidden"
            >
              <div className={cn("grid gap-2", canCreateReservation && canCreateVehicle ? "grid-cols-2" : "grid-cols-1")}>
                {canCreateReservation && (
                  <button
                    ref={canCreateReservation ? quickAddFirstActionRef : undefined}
                    type="button"
                    role="menuitem"
                    onClick={openReservationForm}
                    className="flex min-h-[4.5rem] min-w-11 w-full flex-col items-center justify-center gap-1 rounded-xl border border-ds-line px-2 py-2 text-center text-ds-ink transition-colors hover:bg-ds-brand-soft active:bg-ds-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-brand"
                  >
                    <AppIcon name="calendar-add" size="md" tone="brand" />
                    <span className="max-w-full break-words text-[length:var(--type-label-size)] font-semibold leading-tight [overflow-wrap:anywhere]">
                      {t("quickadd.reservation.title")}
                    </span>
                  </button>
                )}
                {canCreateVehicle && (
                  <button
                    ref={!canCreateReservation ? quickAddFirstActionRef : undefined}
                    type="button"
                    role="menuitem"
                    onClick={openVehicleForm}
                    className="flex min-h-[4.5rem] min-w-11 w-full flex-col items-center justify-center gap-1 rounded-xl border border-ds-line px-2 py-2 text-center text-ds-ink transition-colors hover:bg-ds-brand-soft active:bg-ds-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-brand"
                  >
                    <span className="relative flex h-6 w-6 shrink-0 items-center justify-center text-ds-brand" aria-hidden="true">
                      <AppIcon name="fleet" size="md" tone="current" />
                      <span className="absolute -bottom-1 -end-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-ds-brand text-white ring-2 ring-ds-surface">
                        <AppIcon name="add" size="sm" tone="current" style={{ width: 10, height: 10 }} />
                      </span>
                    </span>
                    <span className="max-w-full break-words text-[length:var(--type-label-size)] font-semibold leading-tight [overflow-wrap:anywhere]">
                      {t("quickadd.vehicle.title")}
                    </span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>
  );

  return (
    <>
      <CockpitLive
        activeTab={effectiveTab}
        visibleTabs={canView}
        onAccessDenied={onAccessDenied}
        onNavigateModule={handleNavigate}
        onCreateReservation={canCreateReservation ? openReservationForm : undefined}
        onCreateVehicle={canCreateVehicle ? openVehicleForm : undefined}
        onReserveVehicle={canCreateReservation && canView.includes("vehicles") ? createReservationForVehicle : undefined}
        onSearchSelect={handleCockpitSearchSelect}
        onSignOut={handleSignOut}
        workspaceAgency={user.agency}
        userMenu={({ placement, compact, onRequestSignOut, preferences }) => (
          <UserMenu user={user} onUserChange={onUserChange} placement={placement}
            compact={compact} onRequestSignOut={onRequestSignOut} mobilePreferences={preferences} />
        )}
        mobileNavigation={mobileNavigation}
      >
        {renderTab(effectiveTab)}
      </CockpitLive>

      <Toaster />
    </>
  );
}
