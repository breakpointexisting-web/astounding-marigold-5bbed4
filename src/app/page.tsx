"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { motionDuration, MOTION_EASE } from "@/lib/motion-durations";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/sonner";
import { LogoutButton, UserMenu, postLogout } from "@/components/shared/user-menu";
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
import { AuditView } from "@/components/views/audit-view";
import { InfractionsView } from "@/components/views/infractions-view";
import { TasrihView } from "@/components/views/tasrih-view";
import { SinistresView } from "@/components/views/sinistres-view";
import { PERMISSIONS, type Role } from "@/lib/permissions";
import type { SearchIndexEntry } from "@/lib/cockpit/dashboard-types";

import { AppIcon, type AppIconName } from "@/components/shared/app-icon";

type Tab = "dashboard" | "vehicles" | "reservations" | "calendar" | "maintenance" | "clients" | "invoices" | "blacklist" | "settings" | "audit" | "infractions" | "tasrih" | "sinistres";

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: string;
  agency: string;
  lastLoginAt?: string | null;
  createdAt?: string | null;
  /** Versionne l'URL de la photo de profil (cache navigateur). */
  updatedAt?: string | null;
}

// Une section = un nom d'icône sémantique (cf. icon-registry.ts).
// Aucun composant d'icône n'est manipulé ici.
const ALL_NAV_ITEMS: { id: Tab; labelKey: string; icon: AppIconName; roles?: Role[]; groupKey: string }[] = [
  { id: "dashboard", labelKey: "nav.dashboard", icon: "dashboard", groupKey: "nav.group.overview" },
  { id: "vehicles", labelKey: "nav.vehicles", icon: "fleet", roles: ["admin", "agent"], groupKey: "nav.group.operations" },
  { id: "reservations", labelKey: "nav.reservations", icon: "reservation", roles: ["admin", "agent"], groupKey: "nav.group.operations" },
  { id: "calendar", labelKey: "nav.calendar", icon: "calendar", roles: ["admin", "agent"], groupKey: "nav.group.operations" },
  { id: "clients", labelKey: "nav.clients", icon: "clients", groupKey: "nav.group.operations" },
  { id: "blacklist", labelKey: "nav.blacklist", icon: "blacklist", roles: ["admin", "agent"], groupKey: "nav.group.operations" },
  { id: "invoices", labelKey: "nav.invoices", icon: "invoice", roles: ["admin", "comptable"], groupKey: "nav.group.finance" },
  { id: "maintenance", labelKey: "nav.maintenance", icon: "maintenance", roles: ["admin", "agent"], groupKey: "nav.group.management" },
  { id: "sinistres", labelKey: "nav.sinistres", icon: "claims", roles: ["admin", "agent", "comptable"], groupKey: "nav.group.management" },
  { id: "infractions", labelKey: "nav.infractions", icon: "infraction", roles: ["admin", "agent", "comptable"], groupKey: "nav.group.management" },
  { id: "tasrih", labelKey: "nav.tasrih", icon: "tasrih", roles: ["admin", "agent", "comptable"], groupKey: "nav.group.management" },
  { id: "settings", labelKey: "nav.settings", icon: "settings", roles: ["admin"], groupKey: "nav.group.management" },
  { id: "audit", labelKey: "nav.audit", icon: "audit", roles: ["admin"], groupKey: "nav.group.management" },
];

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
  const { t } = useI18n();
  const router = useRouter();
  // Utilisateur réel de la session (vérifiée par le middleware).
  // Le repli n'est utilisé que le temps du chargement.
  const [user, setUser] = useState<SessionUser>({
    id: "",
    email: "",
    name: "Administrateur",
    role: "admin",
    agency: "Casablanca",
  });

  // Charge l'utilisateur connecté ; redirige vers /login si la session a expiré.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { credentials: "include" });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (!cancelled && data?.user) setUser(data.user);
      } catch {
        /* réseau indisponible : on garde le repli */
      }
    })();
    return () => { cancelled = true; };
  }, [router]);
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  // Lien profond « ?tab=clients&client=<id> » : utilisé par les écrans qui
  // renvoient vers une fiche à corriger (ex. GSM invalide dans la
  // déclaration préalable). Lu une seule fois, au montage.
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
      if (tab && ALL_NAV_ITEMS.some((i) => i.id === tab)) setActiveTab(tab as Tab);
      const client = params.get("client");
      if (client) setDeepLinkClientId(client);
    })();
    return () => { cancelled = true; };
  }, []);
  // Résultat choisi dans la palette ⌘K de la coque : la section cible
  // s'ouvre avec sa propre recherche pré-remplie (immatriculation, référence…).
  // `nonce` force la ré-application même si on choisit deux fois le même terme.
  const [searchFocus, setSearchFocus] = useState<{ tab: Tab; query: string; nonce: number } | null>(null);
  const [fleetReservationIntent, setFleetReservationIntent] = useState<{ vehicleId: string; nonce: number } | null>(null);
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

  const userRole = user?.role as Role | undefined;
  const perms = userRole ? PERMISSIONS[userRole] : null;

  const NAV_ITEMS = ALL_NAV_ITEMS.filter(item => {
    if (!perms) return true;
    return perms.canView.includes(item.id);
  });

  const effectiveTab = perms && !perms.canView.includes(activeTab) ? "dashboard" : activeTab;
  const canCreateReservation = Boolean(perms?.canView.includes("reservations"));
  const canCreateVehicle = Boolean(perms?.canView.includes("vehicles"));
  const canUseQuickAdd = canCreateReservation || canCreateVehicle;

  // Remise en haut du scrollport à chaque changement d'onglet : sans cela la
  // vue entrante hérite du défilement de la vue quittée. Le scrollport est
  // désormais le `<main class="ck-scroll">` de la coque cockpit (le sélecteur
  // `main` distingue ce scrollport de la navigation latérale, qui porte
  // aussi la classe `ck-scroll`).
  useEffect(() => {
    document.querySelector("main.ck-scroll")?.scrollTo(0, 0);
  }, [effectiveTab]);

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

  const requestTab = (tab: Tab) => {
    // Bascule immédiate : la vue cible monte aussitôt et affiche ses
    // squelettes de chargement sur-le-champ.
    setActiveTab(tab);
  };

  const handleNavigate = (tab: Tab) => {
    // Navigation manuelle : tout pré-remplissage issu d'une recherche
    // précédente est effacé, sinon une ancienne recherche refiltrerait la
    // section à la prochaine visite.
    setSearchFocus(null);
    requestTab(tab);
    setQuickAddOpen(false);
  };

  const createReservationForVehicle = (vehicleId: string) => {
    setFleetReservationIntent({ vehicleId, nonce: Date.now() });
    handleNavigate("reservations");
  };

  // L'action « Nouvelle réservation » de la coque ouvre le formulaire
  // EXISTANT de la section Réservations dès son montage (même mécanisme
  // que `fleetReservationIntent`, aucun formulaire n'est dupliqué).
  const openReservationForm = () => {
    setReservationCreateIntent({ nonce: Date.now() });
    handleNavigate("reservations");
  };

  // Actions du menu de choix : la section cible ouvre son propre formulaire
  // de création dès son montage (mêmes composants et mêmes handlers que les
  // boutons desktop « Nouvelle réservation » / « Ajouter un véhicule »).
  // (Restauration, audit pertes §4.4 — report de l'ancien page.tsx.)
  const openVehicleForm = () => {
    setVehicleCreateIntent({ nonce: Date.now() });
    handleNavigate("vehicles");
  };

  // Déconnexion réelle (restauration, audit pertes §4.3) : exactement le
  // mécanisme de `LogoutButton`, sans réécriture — POST /api/auth/logout
  // puis redirect /login.
  const handleSignOut = useCallback(async () => {
    await postLogout();
    router.replace("/login");
  }, [router]);

  // Sélection dans la palette ⌘K de la coque : ouvre la section du résultat
  // et pré-remplit sa recherche interne (qui isole la fiche exacte).
  // La plaque est la requête naturelle pour un véhicule, le libellé
  // (nom / référence) pour les autres natures.
  const handleCockpitSearchSelect = (entry: SearchIndexEntry) => {
    const tabByKind: Record<SearchIndexEntry["kind"], Tab> = {
      vehicle: "vehicles",
      client: "clients",
      reservation: "reservations",
      invoice: "invoices",
    };
    const tab = tabByKind[entry.kind];
    const query = entry.plate ?? entry.label;
    setSearchFocus({ tab, query, nonce: Date.now() });
    requestTab(tab);
  };

  // Barre de navigation inférieure mobile — report de l'ancien page.tsx
  // (restauration, audit pertes §4.4), tokens legacy traduits vers les
  // équivalents canoniques (phase2-tokens §9.4 ; correction Phase 4 :
  // l'ancien muted → `text-ck-muted`, jamais `text-muted`).
  const renderBottomNavItem = (tab: Tab, labelKey: string, icon: AppIconName) => {
    if (!NAV_ITEMS.some((item) => item.id === tab)) {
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
          "flex min-h-11 min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
          isActive ? "text-brand" : "text-text-faint dark:text-ck-muted",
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
            "bottom-nav-label max-w-full break-words hyphens-auto text-[0.6875rem] leading-tight",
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
      {tab === "vehicles" && <FleetManagementView initialSearch={searchFocus?.tab === "vehicles" ? searchFocus : undefined} onCreateReservation={createReservationForVehicle} createFormIntent={vehicleCreateIntent} onCreateFormIntentHandled={() => setVehicleCreateIntent(null)} />}
      {tab === "reservations" && <ReservationsView initialSearch={searchFocus?.tab === "reservations" ? searchFocus : undefined} createForVehicle={fleetReservationIntent} onCreateForVehicleHandled={() => setFleetReservationIntent(null)} createFormIntent={reservationCreateIntent} onCreateFormIntentHandled={() => setReservationCreateIntent(null)} />}
      {tab === "tasrih" && <TasrihView />}
      {tab === "calendar" && <CalendarView />}
      {tab === "maintenance" && <MaintenanceView />}
      {tab === "sinistres" && <SinistresView />}
      {tab === "clients" && <ClientsView focusClientId={deepLinkClientId} initialSearch={searchFocus?.tab === "clients" ? searchFocus : undefined} />}
      {tab === "invoices" && <InvoicesView initialSearch={searchFocus?.tab === "invoices" ? searchFocus : undefined} />}
      {tab === "blacklist" && <BlacklistView />}
      {tab === "settings" && <SettingsView />}
      {tab === "audit" && <AuditView />}
      {tab === "infractions" && <InfractionsView onNavigate={handleNavigate} />}
    </>
  );

  return (
    <>
      <CockpitLive
        activeTab={effectiveTab}
        visibleTabs={NAV_ITEMS.map((item) => item.id)}
        onNavigateModule={(tab) => handleNavigate(tab as Tab)}
        onCreateReservation={canCreateReservation ? openReservationForm : undefined}
        onSearchSelect={handleCockpitSearchSelect}
        onSignOut={handleSignOut}
        userMenu={<UserMenu user={user} onUserChange={(u) => setUser((prev) => ({ ...prev, ...u }))} />}
        footerExtra={<LogoutButton className="!h-9 !min-h-0 !px-2 !text-[12px]" />}
        footer={<>AHMED RED CARS · {t("nav.tva")}</>}
      >
        {renderTab(effectiveTab)}
      </CockpitLive>

      {/* === Navigation du bas — mobile uniquement ===
          Cinq emplacements fixes : tableau de bord · flotte · ajout ·
          réservations · clients. Le menu latéral garde toutes les autres
          destinations ; aucun lien n'est dupliqué dans cette barre.
          (Restauration, audit pertes §4.4 — report de l'ancien page.tsx,
          tokens legacy traduits, cf. `renderBottomNavItem`.) */}
      <nav
        aria-label={t("nav.mobile")}
        className={cn(
          "bottom-nav-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface-card lg:hidden grid min-h-16 grid-cols-5 items-stretch gap-0 px-1 pt-1",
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
            className="flex min-h-11 min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <span className="relative -top-1.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-solid text-on-brand transition-colors hover:bg-brand-solid-hover">
              <AppIcon name={quickAddOpen ? "close" : "add"} size="lg" tone="current" />
            </span>
            <span className="max-w-full break-words hyphens-auto text-[0.6875rem] leading-tight text-ck-muted">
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
              className="absolute bottom-[calc(100%+0.75rem)] left-1/2 z-10 max-h-[calc(100dvh-8rem)] w-[calc(100vw-1.5rem)] max-w-[19rem] -translate-x-1/2 overflow-y-auto overscroll-contain rounded-card border border-line bg-surface-card p-3 shadow-xl dark:bg-surface-raised dark:shadow-none lg:hidden"
            >
              <div className={cn("grid gap-2", canCreateReservation && canCreateVehicle ? "grid-cols-2" : "grid-cols-1")}>
                {canCreateReservation && (
                  <button
                    ref={canCreateReservation ? quickAddFirstActionRef : undefined}
                    type="button"
                    role="menuitem"
                    onClick={openReservationForm}
                    className="flex min-h-[4.5rem] min-w-11 w-full flex-col items-center justify-center gap-1 rounded-xl border border-line px-2 py-2 text-center text-ink transition-colors hover:bg-brand-soft active:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:text-ink dark:hover:bg-brand-soft dark:active:bg-brand-soft"
                  >
                    <AppIcon name="calendar-add" size="md" tone="brand" />
                    <span className="max-w-full break-words text-[0.75rem] font-semibold leading-tight [overflow-wrap:anywhere]">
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
                    className="flex min-h-[4.5rem] min-w-11 w-full flex-col items-center justify-center gap-1 rounded-xl border border-line px-2 py-2 text-center text-ink transition-colors hover:bg-brand-soft active:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand dark:text-ink dark:hover:bg-brand-soft dark:active:bg-brand-soft"
                  >
                    <span className="relative flex h-6 w-6 shrink-0 items-center justify-center text-brand" aria-hidden="true">
                      <AppIcon name="fleet" size="md" tone="current" />
                      <span className="absolute -bottom-1 -end-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-brand-solid text-on-brand ring-2 ring-surface-card dark:ring-surface-raised">
                        <AppIcon name="add" size="sm" tone="current" style={{ width: 10, height: 10 }} />
                      </span>
                    </span>
                    <span className="max-w-full break-words text-[0.75rem] font-semibold leading-tight [overflow-wrap:anywhere]">
                      {t("quickadd.vehicle.title")}
                    </span>
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      <Toaster />
    </>
  );
}
