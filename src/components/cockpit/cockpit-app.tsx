"use client";

/* ============================================================
   APPLICATION — coque + tableau de bord + palette ⌘K
   ------------------------------------------------------------
   Ce composant est AUTONOME : il ne dépend ni de la base, ni du
   routeur, ni du système d'i18n hérité. Il prend un snapshot (réel
   ou de démonstration) et le rend.

   Pages qui l'utilisent :
     /                    → snapshot réel via /api/dashboard/cockpit
     /cockpit             → démonstration statique (aucune session)
     /cockpit?state=…     → loading · error · empty · extreme

   Phase 4 (cohérence premium) : les derniers contrôles de la coque
   qui restaient en `transition-colors` nu (bascule de langue, menu
   profil, lignes du panneau notifications) suivent désormais la
   même grammaire que le reste — courbe tokenisée
   `duration-[var(--ck-dur-1)] ease-[var(--ck-ease)]` + anneau de
   focus visible `ring-ring/45` sur fond clair.
   ============================================================ */

import * as React from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { Sidebar, Topbar, TopbarIconButton, type NavGroup } from "./ck-shell";
import { CommandPalette } from "./ck-command";
import { CockpitDashboard } from "./cockpit-dashboard";
import { AppIcon } from "@/components/shared/app-icon";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type {
  ActionItemData,
  DashboardSnapshot,
  Locale,
  MovementRow,
  SearchIndexEntry,
} from "@/lib/cockpit/dashboard-types";
import { localized } from "@/lib/cockpit/dashboard-cockpit";

export type CockpitTab =
  | "dashboard"
  | "vehicles"
  | "reservations"
  | "calendar"
  | "clients"
  | "blacklist"
  | "invoices"
  | "maintenance"
  | "sinistres"
  | "infractions"
  | "tasrih"
  | "settings"
  | "audit";

const SECTIONS: Record<CockpitTab, Record<Locale, string>> = {
  dashboard: { fr: "Tableau de bord", ar: "لوحة التحكم" },
  vehicles: { fr: "Flotte", ar: "الأسطول" },
  reservations: { fr: "Réservations", ar: "الحجوزات" },
  calendar: { fr: "Calendrier", ar: "التقويم" },
  clients: { fr: "Clients", ar: "العملاء" },
  blacklist: { fr: "Liste noire", ar: "القائمة السوداء" },
  invoices: { fr: "Factures", ar: "الفواتير" },
  maintenance: { fr: "Maintenance", ar: "الصيانة" },
  sinistres: { fr: "Sinistres", ar: "الحوادث" },
  infractions: { fr: "Infractions", ar: "المخالفات" },
  tasrih: { fr: "Tasrih-Saeq", ar: "التصريح المسبق" },
  settings: { fr: "Paramètres", ar: "الإعدادات" },
  /* Phase 4, étape 13 — l'audit existe dans la navigation de l'app
     (`page.tsx`, admin seul) mais manquait à la coque cockpit : sans
     cette entrée, l'onglet n'était pas atteignable par la nav unifiée. */
  audit: { fr: "Audit", ar: "التدقيق" },
};

export function CockpitApp({
  snapshot,
  loading,
  error,
  onRetry,
  refreshing,
  onRefresh,
  initialLanguage = "fr",
  onNavigateModule,
  onCreateReservation,
  /* Phase 4, étape 13 — migration de coque : la coque cockpit rend
     TOUS les onglets, pas seulement le tableau de bord. Toutes ces props
     sont optionnelles : sans elles (démo /cockpit), le comportement est
     inchangé (onglet interne, toast « sera branché »). */
  activeTab: controlledTab,
  children,
  onSearchSelect,
  visibleTabs,
  /* Restauration (audit pertes §4.1) — branchements optionnels depuis
     l'app réelle (`page.tsx`) : sans eux (/cockpit, /demo), la coque
     garde ses comportements simulés d'aperçu. */
  onSignOut,
  userMenu,
  footerExtra,
  footer,
}: {
  snapshot: DashboardSnapshot;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  initialLanguage?: Locale;
  /** Branchement réel : ouvre un module de l'application existante. */
  onNavigateModule?: (tab: string) => void;
  /** Branchement réel : ouvre le formulaire de réservation. */
  onCreateReservation?: () => void;
  /** Onglet piloté par l'app (page.tsx) : quand il est fourni, la coque
      ne gère plus l'onglet en interne — elle l'affiche. */
  activeTab?: CockpitTab;
  /** Contenu des onglets autres que le tableau de bord (vues de l'app). */
  children?: React.ReactNode;
  /** Branchement réel de la palette ⌘K : ouvre la section du résultat
      avec sa recherche pré-remplie (comme l'ancienne recherche globale). */
  onSearchSelect?: (entry: SearchIndexEntry) => void;
  /** Onglets visibles dans la navigation (filtrage par rôle de l'app) :
      sans elle, tous les onglets s'affichent (démo). */
  visibleTabs?: string[];
  /** Branchement réel : déconnexion de l'app (POST /api/auth/logout).
      Défaut : toast « Déconnexion simulée » (aperçu /cockpit). */
  onSignOut?: () => void;
  /** Menu profil réel de l'app. Défaut : bouton aperçu actuel
      (initiales « AB » en dur + toast « Profil : aperçu »). */
  userMenu?: React.ReactNode;
  /** Contenu additionnel en pied de sidebar (relayé vers le
      `footerExtra` de `Sidebar`). Défaut : rien. */
  footerExtra?: React.ReactNode;
  /** Pied de page sous `main` (desktop seul). Défaut : rien. */
  footer?: React.ReactNode;
}) {
  const { lang: contextLang, setLang: setContextLang } = useI18n();
  const { resolvedTheme, setTheme: setNextTheme } = useTheme();
  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const lang: Locale = contextLang ?? initialLanguage;
  const theme: "light" | "dark" = mounted && resolvedTheme === "dark" ? "dark" : "light";
  const collapsed = React.useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      window.addEventListener("ck-sidebar-toggle", onStoreChange);
      window.addEventListener("storage", onStoreChange);
      return () => {
        window.removeEventListener("ck-sidebar-toggle", onStoreChange);
        window.removeEventListener("storage", onStoreChange);
      };
    },
    () => {
      try {
        return localStorage.getItem("ck-sidebar-collapsed") === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [internalTab, setInternalTab] = React.useState<CockpitTab>("dashboard");
  const notificationsTriggerRef = React.useRef<HTMLButtonElement>(null);
  const notificationsPanelRef = React.useRef<HTMLDivElement>(null);
  /* Onglet effectif : piloté par l'app quand `activeTab` est fourni,
     interne sinon (démo /cockpit, sans branchement réel). */
  const activeTab = controlledTab ?? internalTab;
  const dir: "ltr" | "rtl" = lang === "ar" ? "rtl" : "ltr";

  /* Persistance du repli de la barre latérale (spec § 2.1 : « Repli à 64 px, mémorisé »). */
  const toggleCollapsed = React.useCallback(() => {
    try {
      const next = localStorage.getItem("ck-sidebar-collapsed") !== "1";
      localStorage.setItem("ck-sidebar-collapsed", next ? "1" : "0");
      window.dispatchEvent(new Event("ck-sidebar-toggle"));
    } catch {
      /* stockage indisponible */
    }
  }, []);

  /* Langue + direction sur le document (pour les portails Radix, etc.). */
  React.useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  /* Synchronise <meta name="theme-color"> avec le thème actif. */
  React.useEffect(() => {
    if (!mounted) return;
    const color = theme === "dark" ? "#0B0F19" : "#FFFFFF";
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute("content", color));
  }, [mounted, theme]);

  /* ⌘K / Ctrl K */
  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /* Échap sur le tiroir mobile et le panneau de notifications, avec restitution du focus. */
  React.useEffect(() => {
    if (!notificationsOpen && !mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (notificationsOpen) {
          setNotificationsOpen(false);
          notificationsTriggerRef.current?.focus({ preventScroll: true });
        } else if (mobileOpen) {
          setMobileOpen(false);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [notificationsOpen, mobileOpen]);


  const t = (record: Record<Locale, string>) => record[lang] ?? record.fr;

  const groups: NavGroup[] = React.useMemo(() => {
    const count = (target: string) => snapshot.actions.filter((a) => a.target === target).length;
    const critical = (target: string) =>
      snapshot.actions.some((a) => a.target === target && a.severity === "critical");
    const all: NavGroup[] = [
      {
        key: "pilot",
        label: lang === "fr" ? "Pilotage" : "القيادة",
        items: [
          { id: "dashboard", label: t(SECTIONS.dashboard), icon: "dashboard" },
          { id: "calendar", label: t(SECTIONS.calendar), icon: "calendar" },
        ],
      },
      {
        key: "ops",
        label: lang === "fr" ? "Opérations" : "العمليات",
        items: [
          { id: "vehicles", label: t(SECTIONS.vehicles), icon: "fleet" },
          { id: "reservations", label: t(SECTIONS.reservations), icon: "reservation", count: count("reservations"), critical: critical("reservations") },
          { id: "clients", label: t(SECTIONS.clients), icon: "clients" },
          { id: "blacklist", label: t(SECTIONS.blacklist), icon: "blacklist" },
        ],
      },
      {
        key: "money",
        label: lang === "fr" ? "Finance" : "المالية",
        items: [
          { id: "invoices", label: t(SECTIONS.invoices), icon: "invoice", count: count("invoices"), critical: critical("invoices") },
          { id: "maintenance", label: t(SECTIONS.maintenance), icon: "maintenance", count: count("maintenance") },
        ],
      },
      {
        key: "risk",
        label: lang === "fr" ? "Risques & conformité" : "المخاطر والامتثال",
        items: [
          { id: "sinistres", label: t(SECTIONS.sinistres), icon: "claims" },
          { id: "infractions", label: t(SECTIONS.infractions), icon: "infraction", count: count("infractions") },
          { id: "tasrih", label: t(SECTIONS.tasrih), icon: "tasrih" },
        ],
      },
      {
        key: "admin",
        label: lang === "fr" ? "Administration" : "الإدارة",
        items: [
          { id: "settings", label: t(SECTIONS.settings), icon: "settings" },
          { id: "audit", label: t(SECTIONS.audit), icon: "audit" },
        ],
      },
    ];
    /* Phase 4, étape 13 — filtrage par rôle (visibleTabs de l'app) : sans
       lui, la coque afficherait des onglets interdits au rôle (ex. Flotte
       pour un comptable). Les groupes vidés disparaissent. */
    if (!visibleTabs) return all;
    return all
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => visibleTabs.includes(item.id)),
      }))
      .filter((group) => group.items.length > 0);
  }, [lang, snapshot.actions, visibleTabs]);

  const handleAction = (item: ActionItemData) => {
    const verb = t(item.actionLabel);
    toast(
      lang === "fr"
        ? `« ${verb} » · ${localized(item.title, lang)} — action simulée dans cet aperçu`
        : `« ${verb} » · ${localized(item.title, lang)} — إجراء تجريبي`,
    );
  };

  const handleMovement = (row: MovementRow) => {
    toast(
      lang === "fr"
        ? `${row.kind === "return" ? "Retour clôturé" : "Dossier ouvert"} · ${row.vehicle}`
        : `${row.vehicle} — إجراء تجريبي`,
    );
  };

  const handleCall = (row: MovementRow) => {
    toast(lang === "fr" ? `Appel de ${row.client} (simulé)` : `اتصال بـ ${row.client} (تجريبي)`);
  };

  const handleNavigate = (tab: string) => {
    if (!(tab in SECTIONS)) return;
    /* Phase 4, étape 13 — quand l'app pilote la navigation, TOUTES les
       destinations (tableau de bord compris) lui sont déléguées : sinon
       l'état interne et l'onglet effectif de l'app se désynchroniseraient
       (la coque afficherait le tableau de bord pendant que l'app rend
       encore l'ancienne vue). Sans branchement (démo), comportement
       inchangé : onglet interne + toast « sera branché ». */
    if (onNavigateModule) {
      onNavigateModule(tab);
      return;
    }
    if (tab === "dashboard") {
      setInternalTab("dashboard");
      return;
    }
    setInternalTab(tab as CockpitTab);
    toast(
      lang === "fr"
        ? `« ${SECTIONS[tab as CockpitTab][lang]} » sera branché dans la prochaine itération`
        : `« ${SECTIONS[tab as CockpitTab][lang]} » سيُدمج في المرحلة القادمة`,
    );
  };

  const handleSearchSelect = (entry: SearchIndexEntry) => {
    /* Phase 4, étape 13 — branchée sur l'app quand elle est fournie
       (ouverture de la section + recherche pré-remplie) ; sinon toast
       de démonstration, comme avant. */
    if (onSearchSelect) {
      onSearchSelect(entry);
      return;
    }
    toast(`${t({ fr: "Ouverture de", ar: "فتح" })} ${entry.label}`);
  };

  /* Réf. « Cars » : l'app n'est pas plein écran — elle est posée sur
     un canevas gris très clair, dans une « feuille » blanche aux
     angles arrondis, filet 1 px et ombre douce (dès sm). Sur mobile
     elle reste plein écran (jamais compressée), avec la rangée de
     navigation inférieure de l'app. */
  return (
    <div
      dir={dir}
      className={cn(
        "ck ck-shell-canvas flex h-dvh w-full overflow-hidden p-0 sm:p-2 lg:p-3 xl:p-4",
        theme === "dark" ? "dark text-ck-text" : "text-ck-text",
      )}
    >
      <div className="flex h-full min-h-0 w-full overflow-hidden border-ck-line bg-ck-bg sm:rounded-ck-xl sm:border sm:shadow-ck-2">
      <Sidebar
        groups={groups}
        activeId={activeTab}
        collapsed={collapsed}
        brandSubtitle={t({ fr: "Gestion d’agence", ar: "إدارة الوكالة" })}
        onSelect={(id) => handleNavigate(id)}
        onToggleCollapsed={toggleCollapsed}
        user={{ name: snapshot.user.fullName, role: t(snapshot.user.role) }}
        onSignOut={onSignOut ?? (() => toast(t({ fr: "Déconnexion simulée", ar: "خروج تجريبي" })))}
        footerExtra={footerExtra}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        navLabel={t({ fr: "Navigation principale", ar: "التنقل الرئيسي" })}
        lang={lang}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          section={t(SECTIONS[activeTab])}
          onOpenSearch={() => setSearchOpen(true)}
          searchPlaceholder={t({ fr: "Véhicule, client, plaque, facture…", ar: "مركبة، عميل، لوحة، فاتورة…" })}
          searchHint={t({ fr: "Recherche globale", ar: "بحث شامل" })}
          onOpenMobileNav={() => setMobileOpen(true)}
          lang={lang}
          className="pt-[env(safe-area-inset-top,0px)]"
          right={
            <>
              <TopbarIconButton
                ref={notificationsTriggerRef}
                icon="notification"
                label={t({ fr: "Notifications", ar: "الإشعارات" })}
                badge={snapshot.actions.filter((a) => a.severity === "critical").length}
                ariaExpanded={notificationsOpen}
                ariaHasPopup="dialog"
                ariaControls={notificationsOpen ? "ck-notifications-panel" : undefined}
                onClick={() => setNotificationsOpen((open) => !open)}
              />
              <TopbarIconButton
                icon={theme === "dark" ? "theme-light" : "theme-dark"}
                label={t({ fr: "Basculer le thème", ar: "تغيير المظهر" })}
                onClick={() => setNextTheme(theme === "dark" ? "light" : "dark")}
              />
              <button
                type="button"
                onClick={() => setContextLang(lang === "fr" ? "ar" : "fr")}
                aria-label={t({ fr: "العربية", ar: "Français" })}
                aria-pressed={lang === "ar"}
                title={t({ fr: "العربية", ar: "Français" })}
                /* Phase 4 — courbe tokenisée + anneau de focus clair. */
                className="flex h-10 items-center gap-1.5 rounded-ck-md px-2 text-ck-meta font-medium text-ck-muted transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover hover:text-ck-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 max-sm:h-11"
              >
                <span className="text-ck-sm">ع</span>
                <span className="hidden sm:inline">{lang === "fr" ? "العربية" : "Français"}</span>
              </button>
              <span className="mx-0.5 hidden h-5 w-px bg-ck-line sm:block" aria-hidden="true" />
              {userMenu ?? (
              <button
                type="button"
                /* Phase 4 — courbe tokenisée + anneau de focus clair. */
                className="hidden min-h-10 items-center gap-2 rounded-ck-md py-1 pe-1 ps-1 transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-2 sm:flex"
                onClick={() => toast(t({ fr: "Profil : aperçu", ar: "الملف: معاينة" }))}
              >
                <span
                  aria-hidden="true"
                  className="flex size-7 items-center justify-center rounded-full border border-ck-line bg-ck-sunken text-ck-meta font-semibold text-ck-text"
                >
                  AB
                </span>
                {/* Nom + rôle masqués sous lg : à 768 px ils comprimaient
                    le titre de section jusqu'à « T… » (phase 6, QA A n° 7).
                    L'avatar reste visible, le menu profil est inchangé. */}
                <span className="hidden text-start leading-tight lg:block">
                  <span className="block max-w-[120px] truncate text-ck-meta font-medium text-ck-ink">
                    {snapshot.user.fullName}
                  </span>
                  <span className="block text-ck-meta text-ck-subtle">
                    {t(snapshot.user.role)} · {snapshot.user.agency}
                  </span>
                </span>
              </button>
              )}
            </>
          }
        />

        <main id="contenu-principal" tabIndex={-1} className="ck-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4 pb-[calc(8rem+env(safe-area-inset-bottom,0px))] sm:px-5 lg:px-6 lg:py-6 lg:pb-8">
          <div className="mx-auto w-full max-w-[1320px]">
            {/* Phase 4, étape 13 — migration de coque : hors tableau de bord,
                la coque rend la vue de l'app (children) ; le tableau de bord
                garde son rendu cockpit. Sans children (démo), le tableau de
                bord s'affiche toujours. */}
            {activeTab !== "dashboard" && children ? (
              children
            ) : (
            <CockpitDashboard
              snapshot={snapshot}
              lang={lang}
              loading={loading}
              error={error}
              onRetry={onRetry}
              onNewReservation={() => {
                if (onCreateReservation) {
                  onCreateReservation();
                  return;
                }
                toast(
                  t({
                    fr: "« Nouvelle réservation » ouvre l’assistant de réservation",
                    ar: "« حجز جديد » يفتح معالج الحجز",
                  }),
                );
              }}
              onOpenSearch={() => setSearchOpen(true)}
              onNavigate={handleNavigate}
              onAction={handleAction}
              onMovementAction={handleMovement}
              onCall={handleCall}
              onRefresh={onRefresh}
              refreshing={refreshing}
            />
            )}
          </div>
        </main>
        {/* Restauration (audit pertes §4.1) — pied de page de l'app
            réelle, desktop seul, mêmes classes que l'ancien footer. */}
        {footer ? <footer className="hidden shrink-0 py-1 text-center text-[10px] leading-4 text-ck-subtle lg:block">{footer}</footer> : null}
      </div>
      </div>

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        index={snapshot.searchIndex}
        lang={lang}
        onSelect={handleSearchSelect}
        placeholder={t({ fr: "Rechercher un véhicule, un client, une plaque…", ar: "ابحث عن مركبة، عميل، لوحة…" })}
        emptyLabel={t({ fr: "Aucun résultat", ar: "لا نتائج" })}
        quickActions={[
          {
            id: "qa-new",
            label: t({ fr: "Nouvelle réservation", ar: "حجز جديد" }),
            icon: "add",
            /* Phase 4, étape 13 — ouvre le vrai formulaire quand l'app le
               fournit ; sinon toast de démonstration, comme avant. */
            onSelect: () => {
              if (onCreateReservation) {
                onCreateReservation();
                return;
              }
              toast(t({ fr: "Assistant de réservation", ar: "معالج الحجز" }));
            },
          },
          {
            id: "qa-vehicles",
            label: t({ fr: "Ouvrir la flotte", ar: "فتح الأسطول" }),
            icon: "fleet",
            onSelect: () => handleNavigate("vehicles"),
          },
          {
            id: "qa-invoices",
            label: t({ fr: "Voir les impayés", ar: "عرض غير المؤداة" }),
            icon: "invoice",
            onSelect: () => handleNavigate("invoices"),
          },
          {
            id: "qa-calendar",
            label: t({ fr: "Calendrier des 7 jours", ar: "تقويم 7 أيام" }),
            icon: "calendar",
            onSelect: () => handleNavigate("calendar"),
          },
        ]}
      />

      {notificationsOpen ? (
        <div
          className="fixed inset-0 z-[60]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNotificationsOpen(false);
          }}
          role="presentation"
        >
          <div
            ref={notificationsPanelRef}
            id="ck-notifications-panel"
            role="dialog"
            aria-label={t({ fr: "Notifications", ar: "الإشعارات" })}
            className="absolute end-3 top-14 w-[min(92vw,360px)] origin-top-end overflow-hidden rounded-ck-lg border border-ck-line bg-ck-surface shadow-ck-pop ck-rise sm:end-5"
          >
            <div className="flex items-center justify-between border-b border-ck-line px-3.5 py-2.5">
              <p className="text-ck-sm font-medium text-ck-ink">
                {t({ fr: "Notifications", ar: "الإشعارات" })}
              </p>
              <span className="ck-num rounded-ck-xs bg-ck-danger-soft px-1.5 py-0.5 text-ck-meta font-semibold text-ck-danger">
                {snapshot.actions.filter((a) => a.severity === "critical").length}
              </span>
            </div>
            {snapshot.actions.some((a) => a.severity === "critical") ? (
              <ul className="max-h-[50vh] overflow-y-auto">
                {snapshot.actions
                  .filter((a) => a.severity === "critical")
                  .slice(0, 4)
                  .map((item) => (
                    <li key={item.id} className="border-b border-ck-line/70 last:border-0">
                      <button
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          handleAction(item);
                        }}
                        /* Phase 4 — courbe tokenisée + anneau de focus clair. */
                        className="w-full px-3.5 py-2.5 text-start transition-colors duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] hover:bg-ck-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-inset"
                      >
                        <span className="flex items-center gap-1.5">
                          <AppIcon name="danger" size="sm" className="shrink-0 text-ck-danger" />
                          <span className="truncate text-ck-meta font-medium text-ck-ink">
                            {localized(item.title, lang)}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-ck-sm text-ck-subtle">
                          {localized(item.detail, lang)}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="px-3.5 py-6 text-center text-ck-sm text-ck-muted">
                {t({ fr: "Aucune alerte critique.", ar: "لا تنبيهات حرجة." })}
              </p>
            )}
            <div className="flex justify-end border-t border-ck-line px-2 py-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setNotificationsOpen(false);
                  handleNavigate("reservations");
                }}
              >
                {t({ fr: "Tout voir", ar: "عرض الكل" })}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

    </div>
  );
}