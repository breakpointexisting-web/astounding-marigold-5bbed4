"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { GlobalSearch, type SearchSelection } from "@/components/shared/global-search";
import { AppHeaderChromeProvider, AppHeaderMobileBar, HEADER_BAR_CONTROL } from "@/components/shared/app-header";
import { PendingNavigationProvider } from "@/components/shared/navigation-readiness";
import { DashboardView } from "@/components/views/dashboard-view";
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
import { LanguageToggle } from "@/components/shared/language-toggle";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { NotificationsMenu } from "@/components/shared/notifications-menu";
import { LogoutButton, UserMenu } from "@/components/shared/user-menu";
import { useI18n } from "@/lib/i18n";
import { PERMISSIONS, type Role } from "@/lib/permissions";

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

export default function Home() {
  const { t, lang, setLang, dir } = useI18n();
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
          window.location.href = "/login";
          return;
        }
        const data = await res.json();
        if (!cancelled && data?.user) setUser(data.user);
      } catch {
        /* réseau indisponible : on garde le repli */
      }
    })();
    return () => { cancelled = true; };
  }, []);
  const [activeTab, setActiveTab] = useState<Tab>("dashboard");
  // Vue réellement PEINTE à l'écran. À la navigation, la vue cible se
  // précharge hors champ pendant que celle-ci reste affichée : c'est ce qui
  // supprime le clignotement (skeleton d'une fraction de seconde) sur mobile.
  const [visibleTab, setVisibleTab] = useState<Tab>("dashboard");
  // Vue cible en préchargement (display:none) — `null` = rien en attente.
  // La vue signale sa prète via `PendingNavigationProvider` /
  // `useNavigationReady` (navigation-readiness.tsx), ou le timer de secours
  // ci-dessous bascule dans le pire des cas.
  const [pendingTab, setPendingTab] = useState<Tab | null>(null);
  const pendingRef = useRef<Tab | null>(null);
  const pendingTimer = useRef<number | null>(null);

  const setPending = useCallback((tab: Tab | null) => {
    pendingRef.current = tab;
    setPendingTab(tab);
  }, []);
  const clearPendingTimer = useCallback(() => {
    if (pendingTimer.current !== null) {
      window.clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
    }
  }, []);
  const commitPending = useCallback((tab: Tab) => {
    // Garde : un timer résiduel d'une navigation abandonnée ne doit rien
    // basculer si une navigation plus récente est en attente.
    if (pendingRef.current !== tab) return;
    clearPendingTimer();
    setPending(null);
    setVisibleTab(tab);
  }, [clearPendingTimer, setPending]);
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
      if (tab && ALL_NAV_ITEMS.some((i) => i.id === tab)) {
        const t = tab as Tab;
        // Vue d'entrée : affichée directement, sans préchargement (le
        // premier chargement est celui de la vue elle-même, comme avant).
        setActiveTab(t);
        clearPendingTimer();
        setPending(null);
        setVisibleTab(t);
      }
      const client = params.get("client");
      if (client) setDeepLinkClientId(client);
    })();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => () => clearPendingTimer(), []);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Barre latérale desktop : repliée (icônes seules, 64 px) par défaut,
  // dépliée (240 px) au clic sur le hamburger de l'en-tête. Sur mobile,
  // la barre reste un tiroir superposé piloté par `sidebarOpen`.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [alertsCount, setAlertsCount] = useState(0);
  const [infractionsCount, setInfractionsCount] = useState(0);
  // Sur mobile, la recherche de l'en-tête devient une icône qui ouvre un champ.
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  // Résultat choisi dans la recherche globale de l'en-tête : la section cible
  // s'ouvre avec sa propre recherche pré-remplie (immatriculation, référence…).
  // `nonce` force la ré-application même si on choisit deux fois le même terme.
  const [searchFocus, setSearchFocus] = useState<{ tab: Tab; query: string; nonce: number } | null>(null);
  const [fleetReservationIntent, setFleetReservationIntent] = useState<{ vehicleId: string; nonce: number } | null>(null);
  // « + » central de la barre de navigation inférieure (mobile) : il n'ouvre
  // plus directement Réservations, il propose un choix (réservation / véhicule).
  // Chaque choix ouvre le formulaire EXISTANT de sa section grâce à une
  // intention appliquée au montage de la vue — même mécanisme que
  // `fleetReservationIntent`, aucun formulaire n'est dupliqué.
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [reservationCreateIntent, setReservationCreateIntent] = useState<{ nonce: number } | null>(null);
  const [vehicleCreateIntent, setVehicleCreateIntent] = useState<{ nonce: number } | null>(null);

  const userRole = user?.role as Role | undefined;
  const perms = userRole ? PERMISSIONS[userRole] : null;

  const NAV_ITEMS = ALL_NAV_ITEMS.filter(item => {
    if (!perms) return true;
    return perms.canView.includes(item.id);
  });

  const effectiveTab = perms && !perms.canView.includes(activeTab) ? "dashboard" : activeTab;

  // Charger les alertes au démarrage
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/dashboard", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setAlertsCount(data.maintenanceDue?.length || 0);
            // Badge Infractions : dossiers nécessitant une action (données DB).
            setInfractionsCount(data.infractions?.needsAction || 0);
          }
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  // Le menu de choix du « + » se ferme à la touche Échap (clavier / lecteur
  // d'écran). Le changement de section le ferme aussi (cf. handleNavigate).
  useEffect(() => {
    if (!quickAddOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuickAddOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quickAddOpen]);

  const requestTab = (tab: Tab) => {
    if (tab === activeTab) return;
    // Bascule immédiate du chrome : l'en-tête, la barre du bas et la Sidebar
    // (layout partagé) restent en place et indiquent la section cible.
    // La VUE cible se monte hors champ (préchargement) ; la vue courante
    // reste peinte jusqu'au signal de prète — plus de skeleton visible,
    // plus de saut de contenu à la navigation.
    setActiveTab(tab);
    if (tab === visibleTab) {
      // Retour sur la vue affichée : le préchargement en cours est inutile.
      clearPendingTimer();
      setPending(null);
      return;
    }
    setPending(tab);
    clearPendingTimer();
    // Secours (vue sans useNavigationReady, ou réseau trop lent) : on
    // bascule quand même — au-delà d'une seconde, le skeleton de la vue
    // est légitime (chargement déjà > 150 ms).
    pendingTimer.current = window.setTimeout(() => commitPending(tab), 1000);
  };

  const handleNavigate = (tab: Tab) => {
    // Navigation manuelle : tout pré-remplissage issu d'une recherche
    // précédente est effacé, sinon une ancienne recherche refiltrerait la
    // section à la prochaine visite.
    setSearchFocus(null);
    requestTab(tab);
    setSidebarOpen(false);
    setQuickAddOpen(false);
  };

  const createReservationForVehicle = (vehicleId: string) => {
    setFleetReservationIntent({ vehicleId, nonce: Date.now() });
    handleNavigate("reservations");
  };

  // Actions du menu de choix : la section cible ouvre son propre formulaire
  // de création dès son montage (mêmes composants et mêmes handlers que les
  // boutons desktop « Nouvelle réservation » / « Ajouter un véhicule »).
  const openReservationForm = () => {
    setReservationCreateIntent({ nonce: Date.now() });
    handleNavigate("reservations");
  };

  const openVehicleForm = () => {
    setVehicleCreateIntent({ nonce: Date.now() });
    handleNavigate("vehicles");
  };

  // Sélection dans la recherche globale : ouvre la section du résultat et
  // pré-remplit sa recherche interne (qui isole la fiche exacte).
  const handleSearchSelect = ({ tab, query }: SearchSelection) => {
    setSearchFocus({ tab, query, nonce: Date.now() });
    requestTab(tab);
    setSidebarOpen(false);
    setMobileSearchOpen(false);
    setQuickAddOpen(false);
  };

  const activeLabel = t(NAV_ITEMS.find((i) => i.id === effectiveTab)?.labelKey || "nav.dashboard");

  // Sections migrées vers l'en-tête unifié (AppHeader). Sur ces onglets,
  // la barre mobile ci-dessous se retire : AppHeader fournit la barre
  // (verre clair) ET le bloc titre, dans la zone de défilement.
  // La Navbar desktop reste ici, inchangée.
  const headerMigrated = [
    "dashboard", "vehicles", "reservations", "calendar", "clients", "blacklist",
    "invoices", "maintenance", "sinistres", "infractions", "tasrih", "settings", "audit",
  ].includes(effectiveTab);

  // Contrôles de la barre mobile de AppHeader — mêmes composants et mêmes
  // handlers que la navbar d'origine (recherche plein écran, cloche, avatar).
  // États visuels partagés avec la barre (un seul endroit : AppHeader).
  const headerChrome = {
    // Même titre que la bannière du module, lisible en entier à 360 px.
    title: effectiveTab === "tasrih" ? "Tasrih-Saeq" : activeLabel,
    onMenu: () => setSidebarOpen(true),
    controls: (
      <>
        {/* Recherche mobile — icône qui ouvre un champ plein-bar. */}
        <button
          type="button"
          onClick={() => setMobileSearchOpen(true)}
          aria-label={t("header.open_search")}
          className={cn(
            "flex h-11 w-11 items-center justify-center rounded-full",
            HEADER_BAR_CONTROL,
          )}
        >
          <AppIcon name="search" size="md" />
        </button>

        {/* Centre de notifications — mêmes données et mêmes handlers. */}
        <NotificationsMenu
          onBrand
          onNavigate={(tab) => handleNavigate(tab as Tab)}
          className="h-11 w-11"
        />

        {/* Menu utilisateur — avatar seul sur la barre mobile. */}
        <UserMenu
          onBrand
          user={user}
          onUserChange={(u) => setUser((prev) => ({ ...prev, ...u }))}
          className="relative z-10"
        />
      </>
    ),
    // Champ de recherche mobile — remplace la barre à l'ouverture.
    // Même recherche globale que sur desktop ; pose claire pour la
    // lisibilité du champ, au-dessus de la barre.
    overlay: mobileSearchOpen ? (
      <div className="absolute inset-x-0 top-0 z-10 flex h-[calc(3.5rem+env(safe-area-inset-top,0px))] items-center gap-2 bg-th-surface/95 px-3 pt-[env(safe-area-inset-top,0px)] lg:hidden">
        <GlobalSearch
          autoFocus
          onSelect={handleSearchSelect}
          wrapperClassName="min-w-0 flex-1"
        />
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0"
          onClick={() => setMobileSearchOpen(false)}
          aria-label={t("header.close_search")}
        >
          <AppIcon name="close" size="md" />
        </Button>
      </div>
    ) : null,
  };

  const renderTab = (tab: Tab) => (
    <>
      {tab === "dashboard" && <DashboardView onNavigate={handleNavigate} />}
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

  // Vue réellement peinte (filtre permissions : même repli que
  // `effectiveTab`), plus la vue en préchargement si une navigation est en
  // attente. Les deux montent côte à côte dans le scrollport : la première
  // est visible, la seconde `hidden` (display:none) le temps de son
  // préchargement.
  const effectiveVisibleTab: Tab =
    perms && !perms.canView.includes(visibleTab) ? "dashboard" : visibleTab;
  const renderedTabs: { tab: Tab; preloading: boolean }[] = [
    { tab: effectiveVisibleTab, preloading: false },
  ];
  if (pendingTab && pendingTab !== effectiveVisibleTab) {
    renderedTabs.push({ tab: pendingTab, preloading: true });
  }

  return (
    /* Coque plein viewport : seul le contenu défile (la feuille), l'en-tête
       et la barre latérale restent en place. Le canevas est LE fond de
       référence : tout le reste s'y définit par palier de ton.
       #F2F5FA = canevas gris-bleu très pâle (alias `--paper`), cartes
       blanches détachées par filet + ombre légère. */
    <div className="app-shell flex h-dvh overflow-hidden">
      {/* Sidebar mobile overlay */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-overlay lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Barre latérale — panneau clair (blanc chaud) : texte pierre, actif navy.
          Desktop : dans le flux (`lg:static`), repliée à 64 px (icônes seules)
          par défaut, dépliée à 240 px au clic sur le hamburger de l'en-tête ;
          une infobulle nomme chaque entrée en mode replié. Mobile : tiroir
          superposé piloté par `sidebarOpen`.
          ⚠️ Cascade Tailwind v4 : le repli hors écran vit uniquement sous `lg`
          (`max-lg:`), sinon il écrase la position desktop (cf. historique). */}
      <aside
        className={cn(
          "app-sidebar flex shrink-0 flex-col border-r border-white/10 bg-gradient-to-b from-[#0B1F4D] to-[#0A1633] transition-[width,transform] duration-200",
          "fixed inset-y-0 start-0 z-50 w-[85vw] max-w-[272px] shadow-[0_16px_40px_-16px_rgba(16,24,40,0.18)] dark:shadow-none",
          sidebarOpen
            ? "translate-x-0"
            : "max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full",
          "lg:static lg:z-auto lg:shadow-none lg:translate-x-0",
          sidebarCollapsed ? "lg:w-16" : "lg:w-60"
        )}
      >
        {/* Logo — 52 px sur mobile ; 64 px sur desktop, aligné sur la
            navbar h-16 (le drawer mobile garde sa hauteur d'origine). */}
        <div className={cn(
          "flex h-[52px] shrink-0 items-center gap-2 px-2 lg:h-16",
          sidebarCollapsed ? "lg:justify-center lg:px-0" : "lg:px-3"
        )}>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-th-surface/10 border border-white/10">
              <img src="/logo-agence.png" alt="AHMED RED CARS" className="h-full w-full object-cover" />
            </div>
            <div className={cn(sidebarCollapsed && "lg:hidden")}>
              <p className="text-[13px] font-extrabold leading-tight tracking-tight !text-white">
                AHMED<span className="!text-white"> RED </span>CARS
              </p>
              <p className="text-[11px] font-medium tracking-wide !text-white/60">Agence de location · Maroc</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="ms-auto !text-white/70 hover:!text-white hover:!bg-th-surface/10 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <AppIcon name="close" size="sm" />
          </Button>
        </div>

        {/* Navigation — groupes discrets en minuscules */}
        <nav className="flex-1 overflow-y-auto px-2 py-2 scrollbar-thin">
          {(() => {
            const groups: string[] = [];
            NAV_ITEMS.forEach((item) => { if (!groups.includes(item.groupKey)) groups.push(item.groupKey); });
            return groups.map((group) => (
              <div key={group} className="mb-2 last:mb-0">
                <p className={cn("drawer-label px-2 pb-1 pt-1 !text-th-faint dark:!text-th-faint uppercase tracking-wider", sidebarCollapsed && "lg:hidden")}>{t(group)}</p>
                <div className="flex flex-col gap-1">
                {NAV_ITEMS.filter((i) => i.groupKey === group).map((item) => {
                  const isActive = effectiveTab === item.id;
                  const label = t(item.labelKey);
                  const badge = item.id === "maintenance" ? alertsCount : item.id === "infractions" ? infractionsCount : 0;
                  const button = (
                    <button
                      onClick={() => handleNavigate(item.id)}
                      aria-current={isActive ? "page" : undefined}
                      aria-label={label}
                      className={cn(
                        "group relative flex w-full items-center gap-2 rounded-lg border-s-2 px-2 py-2 text-[13px] transition-colors duration-150",
                        sidebarCollapsed && "lg:justify-center lg:px-0 lg:border-s-0",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1F4D] dark:focus-visible:ring-offset-[#080D18]",
                        isActive
                          ? "border-th-brand-text bg-th-brand font-semibold !text-white shadow-sm dark:shadow-none"
                          : "border-transparent font-medium !text-white/85 dark:!text-th-ink/85 hover:!bg-th-surface/10 hover:!text-white"
                      )}
                    >
                      <AppIcon
                        name={item.icon}
                        size="md"
                        tone="current"
                        hoverTone="current"
                        className={cn("shrink-0 transition-colors", isActive ? "!text-white" : "!text-white/85 dark:!text-th-ink/85 group-hover:!text-white")}
                      />
                      <span className={cn("flex-1 truncate text-start", sidebarCollapsed && "lg:hidden")}>{label}</span>
                      {badge > 0 && (
                        <span className={cn(
                          // Maintenance : compteur ROUGE AHMED RED (#D90429)
                          // qui pulse doucement — c'est le seul signal de la
                          // barre latérale qui appelle une action. Les autres
                          // compteurs (infractions) restent au navy de marque.
                          item.id === "maintenance"
                            ? "animate-pulse rounded-full bg-[#D90429] px-1.5 py-0.5 text-xs font-bold tabular-nums text-white motion-reduce:animate-none"
                            : "rounded-full bg-th-brand px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-brand-foreground",
                          sidebarCollapsed && "lg:absolute lg:end-1 lg:top-1 lg:px-1 lg:py-px"
                        )}>{badge}</span>
                      )}
                    </button>
                  );
                  // Mode replié (desktop) : infobulle au survol — le tiroir
                  // mobile affiche toujours les libellés en clair.
                  if (!sidebarCollapsed) return <div key={item.id}>{button}</div>;
                  return (
                    <Tooltip key={item.id}>
                      <TooltipTrigger asChild>{button}</TooltipTrigger>
                      <TooltipContent side={dir === "rtl" ? "left" : "right"} sideOffset={8}>
                        {label}
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
                </div>
              </div>
            ));
          })()}
        </nav>

        {/* Préférences d'affichage — mobile uniquement (langue et thème
            vivent dans le drawer ; l'en-tête mobile ne garde que
            menu · titre · cloche · avatar). */}
        <div className="mt-2 px-4 py-3 lg:hidden" aria-label={t("header.preferences")}>
          <p className="drawer-label px-0 pb-2 !text-th-faint dark:!text-th-faint uppercase tracking-wider">{t("header.preferences")}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === "fr" ? "ar" : "fr")}
              className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 text-sm font-medium !text-white/85 dark:!text-th-ink/85 transition-colors hover:!bg-th-surface/10 hover:!text-white"
            >
              <AppIcon name="language" size="md" tone="current" className="shrink-0 !text-white/85 dark:!text-th-ink/85" />
              <span className="flex-1 truncate text-start">{t("drawer.language")}</span>
              <span className="rounded-full bg-th-surface px-2 py-0.5 text-[11px] font-semibold text-[#0B1F4D] dark:bg-th-raised dark:text-th-ink">
                {lang === "fr" ? "AR" : "FR"}
              </span>
            </button>
            <div className="flex h-11 items-center rounded-lg px-1">
              <ThemeToggle className="!text-white/80 hover:!text-white hover:!bg-th-surface/10" />
            </div>
          </div>
        </div>

        {/* Déconnexion toujours accessible, y compris sur mobile (le menu
            utilisateur du bandeau reste le chemin principal). */}
        <div className="p-2">
          <LogoutButton
            className={cn(sidebarCollapsed && "lg:w-10 lg:gap-0 lg:px-0")}
            labelClassName={cn(sidebarCollapsed && "lg:hidden")}
          />
        </div>
      </aside>

      {/* Main content — la barre latérale desktop est dans le flux :
          cette colonne prend tout l'espace restant (80-85 % de l'écran).
          Le fournisseur ci-dessous alimente la barre mobile de AppHeader
          (titre, tiroir, recherche, cloche, avatar) dans les vues migrées. */}
      <AppHeaderChromeProvider value={headerChrome}>
      <div className="flex h-dvh min-w-0 flex-1 flex-col overflow-hidden">
        {/* Navbar desktop +, le temps de la migration, barre mobile des
            onglets non migrés.
            Desktop (≥ lg) — barre claire unifiée : 64 px, verre blanc
            bg-th-surface/80 + flou, filet #E2E8F0, texte #0F172A / #64748B ;
            hamburger (replier/déplier) · fil d'ariane + recherche à gauche ·
            notifications + langue + thème + avatar à droite.
            Mobile (< lg) — onglets NON migrés : ancienne barre claire
            52 px (menu · titre · recherche · cloche · avatar), inchangée ;
            onglets MIGRÉS : retirée — AppHeader
            fournit la barre ET le bloc titre dans la zone de
            défilement. */}
        <header
          className={cn(
            "sticky top-0 z-30 flex shrink-0 items-center gap-2 px-4 py-2",
            // Desktop : verre blanc, filet #E2E8F0, focus bleu #2563EB.
            "lg:h-16 lg:border-b lg:border-th-line lg:bg-th-surface/80 lg:bg-none lg:shadow-none lg:backdrop-blur-md lg:focus-visible:ring-2 lg:focus-visible:ring-th-brand-text dark:lg:border-surface-card-hover dark:lg:bg-surface-sheet/80",
            headerMigrated
              ? // Migré : la barre mobile vit dans AppHeader (la vue).
                "max-lg:hidden"
              : // Non migré : ancienne barre mobile claire, inchangée.
                "h-[52px] border-b border-th-line bg-gradient-to-r from-th-brand-soft via-th-app to-th-surface shadow-sm dark:shadow-none dark:border-surface-card-hover dark:from-surface-sheet dark:via-surface-sheet dark:to-surface-sheet",
          )}
        >
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label={t("nav.more")}
          >
            <AppIcon name="menu" size="md" />
          </Button>

          {/* Hamburger desktop : replie / déplie la barre latérale */}
          <Button
            variant="ghost"
            size="icon"
            className="hidden h-8 w-8 lg:inline-flex"
            onClick={() => setSidebarCollapsed((v) => !v)}
            aria-label={sidebarCollapsed ? t("header.expand_sidebar") : t("header.collapse_sidebar")}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? t("header.expand_sidebar") : t("header.collapse_sidebar")}
          >
            <AppIcon name="menu" size="md" />
          </Button>

          {/* Titre de la page — mobile */}
          <p className="h-data-1 min-w-0 flex-1 truncate lg:hidden">{activeLabel}</p>

          {/* Fil d'ariane discret — desktop uniquement */}
          <div className="hidden items-center gap-1.5 text-[13px] text-muted-foreground lg:flex">
            <span className="font-medium text-foreground/70">AHMED RED CARS</span>
            <AppIcon name="chevron-right" size="sm" />
            <span className="font-semibold text-foreground">{activeLabel}</span>
          </div>

          {/* Recherche globale — véhicules, clients, réservations, factures.
              Un résultat choisi ouvre la section et pré-remplit sa recherche. */}
          <GlobalSearch
            onSelect={handleSearchSelect}
            wrapperClassName="hidden w-[280px] shrink-0 md:block lg:ms-2"
          />

          <div className="flex flex-1 items-center justify-end gap-1.5 md:flex-none">
            {/* Recherche mobile — icône qui ouvre un champ plein écran */}
            {!mobileSearchOpen && (
              <Button
                variant="ghost"
                size="icon"
                className="sm:hidden"
                onClick={() => setMobileSearchOpen(true)}
                aria-label={t("header.open_search")}
              >
                <AppIcon name="search" size="md" />
              </Button>
            )}

            {/* Centre de notifications — nouvelles réservations en tête,
                puis alertes (retours, maintenances, impayés, infractions).
                Visible par tous les rôles : le contenu est filtré côté API. */}
            <NotificationsMenu onNavigate={(tab) => handleNavigate(tab as Tab)} />

            {/* Langue et thème — desktop dans l'en-tête, mobile dans le drawer */}
            <div className="hidden items-center gap-1.5 sm:flex">
              <LanguageToggle />
              <ThemeToggle />
            </div>

            {/* Menu utilisateur — avatar seul sur mobile, identité complète
                sur desktop (« Mon profil », mot de passe, déconnexion). */}
            <UserMenu
              user={user}
              onUserChange={(u) => setUser((prev) => ({ ...prev, ...u }))}
              className="relative z-10 max-md:ms-1 max-md:h-11 max-md:w-11 max-md:justify-center max-md:rounded-xl"
            />
          </div>

          {/* Champ de recherche mobile — remplace la barre à l'ouverture.
              Même recherche globale que sur desktop. */}
          {mobileSearchOpen && (
            <div className="absolute inset-x-0 top-0 z-40 flex h-[52px] items-center gap-2 bg-th-surface/95 px-3 sm:hidden">
              <GlobalSearch
                autoFocus
                onSelect={handleSearchSelect}
                wrapperClassName="flex-1"
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileSearchOpen(false)}
                aria-label={t("header.close_search")}
              >
                <AppIcon name="close" size="md" />
              </Button>
            </div>
          )}
        </header>

        {/* === ZONE DE CONTENU ===
            Elle prend tout l'espace restant (flex-1) et défile EN ELLE-MÊME :
            l'en-tête et la barre latérale ne bougent jamais. Densité compacte
            (`p-3`) : la zone de données utile couvre 80-85 % de l'écran.
            Sur mobile, le bas dégage la barre de navigation inférieure. */}
        <main
          className={cn(
            "relative min-h-0 min-w-0 flex-1 overflow-auto p-3 pb-28 lg:pb-3",
            // La barre mobile partagée est le premier enfant de ce scrollport.
            // Aucun padding haut sur les vues migrées : elle reste collée au
            // bord de la zone de défilement, comme avant.
            headerMigrated && "max-lg:pt-0",
            // Sombre : fond bg-app (th-app) sur le Tableau de bord ; les
            // autres onglets gardent leur fond sombre d'origine.
            effectiveTab === "dashboard" ? "dark:bg-th-app" : "dark:bg-surface-canvas",
            // Fond mobile #F6F8FB pour le Tableau de bord, la Flotte, la
            // Maintenance, les Clients et les Sinistres ; les autres onglets et le
            // desktop gardent leur fond d'origine.
            (effectiveTab === "dashboard" ||
              effectiveTab === "vehicles" ||
              effectiveTab === "maintenance" ||
              effectiveTab === "clients" ||
              effectiveTab === "sinistres") &&
              "max-lg:bg-th-app",
          )}
        >
          <AppHeaderMobileBar />
          {renderedTabs.map(({ tab, preloading }) => (
            <motion.div
              key={tab}
              // Fondu de 100 ms maximum (opacity seule) à l'apparition de la
              // vue : retour visuel immédiat, aucun autre mouvement d'entrée.
              // La vue en préchargement reste à opacité 0 (et `hidden`)
              // jusqu'à la bascule : le fondu joue alors sur un contenu
              // DÉJÀ CHARGÉ — plus d'éclair skeleton au montage.
              initial={{ opacity: 0 }}
              animate={{ opacity: preloading ? 0 : 1 }}
              transition={{ duration: 0.1, ease: "easeOut" }}
              className={cn("min-w-0", preloading && "hidden")}
            >
              <PendingNavigationProvider
                preloading={preloading}
                onReady={() => commitPending(tab)}
              >
                {renderTab(tab)}
              </PendingNavigationProvider>
            </motion.div>
          ))}
        </main>

        {/* Pied de page minimal — 24 px, une ligne centrée. */}
        <footer className="hidden shrink-0 py-1 text-center text-[10px] leading-4 text-th-muted lg:block">
          AHMED RED CARS · {t("nav.tva")}
        </footer>
      </div>
      </AppHeaderChromeProvider>

      {/* === Bottom Navigation — Mobile only ===
          Barre claire, éléments neutres ; seul l'élément actif passe au
          navy de marque. Le « + » central reste le point de marque de
          l'interface. Zone de sécurité iOS via .bottom-nav-safe. */}
      <nav className="bottom-nav-safe fixed bottom-0 left-0 right-0 z-40 flex h-16 items-center justify-around border-t border-th-line/60 bg-th-surface/95 dark:!border-th-line dark:bg-th-surface/95 lg:hidden">
        <button
          onClick={() => handleNavigate("dashboard")}
          aria-current={effectiveTab === "dashboard" ? "page" : undefined}
          className={cn("group flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 px-2 transition-colors", effectiveTab === "dashboard" ? "text-brand-text dark:text-th-brand-text" : "text-text-faint dark:text-th-muted")}
        >
          <AppIcon name="dashboard" size="md" tone={effectiveTab === "dashboard" ? "brand" : "neutral"} hoverTone="brand" />
          <span className={cn("text-[11px]", effectiveTab === "dashboard" ? "font-semibold" : "font-medium")}>{t("nav.dashboard")}</span>
        </button>
        {perms?.canView.includes("vehicles") && (
          <button
            onClick={() => handleNavigate("vehicles")}
            aria-current={effectiveTab === "vehicles" ? "page" : undefined}
            className={cn("group flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 px-2 transition-colors", effectiveTab === "vehicles" ? "text-brand-text dark:text-th-brand-text" : "text-text-faint dark:text-th-muted")}
          >
            <AppIcon name="fleet" size="md" tone={effectiveTab === "vehicles" ? "brand" : "neutral"} hoverTone="brand" />
            <span className={cn("text-[11px]", effectiveTab === "vehicles" ? "font-semibold" : "font-medium")}>{t("nav.fleet")}</span>
          </button>
        )}
        {/* Bouton « + » central — action principale. Il ne navigue plus :
            il ouvre le menu de choix (feuille du bas ci-dessous) et son
            pictogramme pivote de 45° (croix) tant que le menu est ouvert.
            Apparence inchangée : rond, bleu de marque, au centre. */}
        {perms?.canView.includes("reservations") && (
          <button
            onClick={() => setQuickAddOpen((open) => !open)}
            aria-label={t("quickadd.trigger")}
            aria-haspopup="dialog"
            aria-expanded={quickAddOpen}
            className="flex h-12 w-12 -mt-4 items-center justify-center rounded-full bg-th-brand text-brand-foreground transition-colors hover:bg-brand-hover dark:bg-th-brand dark:text-white dark:hover:bg-th-brand"
          >
            <AppIcon
              name="add"
              size="lg"
              tone="current"
              className={cn("transition-transform duration-200", quickAddOpen && "rotate-45")}
            />
          </button>
        )}
        {perms?.canView.includes("reservations") && (
          <button
            onClick={() => handleNavigate("reservations")}
            aria-current={effectiveTab === "reservations" ? "page" : undefined}
            className={cn("group flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 px-2 transition-colors", effectiveTab === "reservations" ? "text-brand-text dark:text-th-brand-text" : "text-text-faint dark:text-th-muted")}
          >
            <AppIcon name="reservation" size="md" tone={effectiveTab === "reservations" ? "brand" : "neutral"} hoverTone="brand" />
            <span className={cn("text-[11px]", effectiveTab === "reservations" ? "font-semibold" : "font-medium")}>{t("nav.reservations")}</span>
          </button>
        )}
        {/* More menu */}
        <button
          onClick={() => setSidebarOpen(true)}
          aria-label={t("nav.more")}
          className="group flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 px-2 text-muted-foreground dark:!text-th-muted transition-colors"
        >
          <AppIcon name="menu" size="md" tone="neutral" hoverTone="brand" />
          <span className="text-[11px] font-medium">{t("nav.more")}</span>
        </button>
      </nav>

      {/* === Menu de choix du « + » (mobile) ===
          Feuille du bas posée AU-DESSUS de la barre de navigation
          (`z-[61]` contre `z-40` pour le nav) : jamais coupée par le bas de
          l'écran grâce au rembourrage `env(safe-area-inset-bottom)`.
          Deux entrées seulement — réservation et véhicule — qui ouvrent les
          formulaires existants de leurs sections (rien n'est dupliqué).
          Fermeture : clic sur le voile, choix d'une entrée, touche Échap
          (cf. l'effet dédié) et changement de section (cf. handleNavigate).
          Le desktop n'est pas concerné : cette barre est `lg:hidden`. */}
      <AnimatePresence>
        {quickAddOpen && (
          <motion.div
            key="quickadd-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setQuickAddOpen(false)}
            className="fixed inset-0 z-[60] bg-black/40 lg:hidden"
            aria-hidden="true"
          />
        )}
        {quickAddOpen && (
          <motion.div
            key="quickadd-panel"
            role="dialog"
            aria-modal="true"
            aria-label={t("quickadd.title")}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-x-0 bottom-0 z-[61] rounded-t-3xl bg-th-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-2xl dark:bg-th-raised dark:shadow-none lg:hidden"
          >
            {/* Poignée de préhension — slate-300 écrit en hexadécimal :
                le projet interdit les utilitaires froids `*-slate-*`
                (tests/color-system.test.ts) mais utilise déjà ces mêmes
                valeurs en notation arbitraire (#E2E8F0, #64748B…). */}
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-th-line-strong dark:bg-th-line-strong" aria-hidden="true" />

            <h2 className="text-lg font-bold text-th-ink dark:!text-th-ink">{t("quickadd.title")}</h2>

            <div className="mt-4 flex flex-col gap-3">
              {perms?.canView.includes("reservations") && (
                <button
                  type="button"
                  onClick={openReservationForm}
                  className="flex w-full items-center gap-3 rounded-2xl border border-th-line p-4 text-start transition-colors hover:bg-th-brand-soft active:bg-th-brand-soft dark:border-th-line dark:hover:bg-th-brand-soft dark:active:bg-th-brand-soft"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-th-brand-soft text-th-brand-text dark:bg-th-brand-soft dark:text-th-brand-text">
                    <AppIcon name="calendar-add" size="lg" tone="current" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-th-ink dark:text-th-ink">{t("quickadd.reservation.title")}</span>
                    <span className="block text-sm text-th-muted dark:text-th-muted">{t("quickadd.reservation.subtitle")}</span>
                  </span>
                  <AppIcon name="chevron-right" size="md" tone="neutral" className="shrink-0 rtl:rotate-180" />
                </button>
              )}
              {perms?.canView.includes("vehicles") && (
                <button
                  type="button"
                  onClick={openVehicleForm}
                  className="flex w-full items-center gap-3 rounded-2xl border border-th-line p-4 text-start transition-colors hover:bg-th-brand-soft active:bg-th-brand-soft dark:border-th-line dark:hover:bg-th-brand-soft dark:active:bg-th-brand-soft"
                >
                  <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-th-brand-soft text-th-brand-text dark:bg-th-brand-soft dark:text-th-brand-text">
                    <AppIcon name="fleet" size="lg" tone="current" />
                    {/* Le « + » qui transforme la voiture en « ajouter un véhicule » */}
                    <span className="absolute -bottom-1 -end-1 flex h-5 w-5 items-center justify-center rounded-full bg-th-brand text-white ring-2 ring-th-surface dark:ring-th-raised">
                      <AppIcon name="add" size="sm" tone="current" style={{ width: 12, height: 12 }} />
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-th-ink dark:text-th-ink">{t("quickadd.vehicle.title")}</span>
                    <span className="block text-sm text-th-muted dark:text-th-muted">{t("quickadd.vehicle.subtitle")}</span>
                  </span>
                  <AppIcon name="chevron-right" size="md" tone="neutral" className="shrink-0 rtl:rotate-180" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Toaster />
    </div>
  );
}
