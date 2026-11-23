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
   ============================================================ */

import * as React from "react";
import { cn } from "@/lib/utils";
import { Sidebar, Topbar, TopbarIconButton, type NavGroup } from "./ck-shell";
import { CommandPalette } from "./ck-command";
import { CockpitDashboard } from "./cockpit-dashboard";
import { CkIcon } from "./ck-icon";
import { CkButton } from "./ck-primitives";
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
  | "settings";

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
}) {
  const [lang, setLang] = React.useState<Locale>(initialLanguage);
  const [theme, setTheme] = React.useState<"light" | "dark">("light");
  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<CockpitTab>("dashboard");
  const [toast, setToast] = React.useState<string | null>(null);
  const dir: "ltr" | "rtl" = lang === "ar" ? "rtl" : "ltr";

  /* Langue + direction sur le document (pour les portails Radix, etc.). */
  React.useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  /* Thème : la classe vit sur <html> pour rester compatible next-themes. */
  React.useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.style.colorScheme = theme;
  }, [theme]);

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

  React.useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const t = (record: Record<Locale, string>) => record[lang] ?? record.fr;

  const groups: NavGroup[] = React.useMemo(() => {
    const count = (target: string) => snapshot.actions.filter((a) => a.target === target).length;
    const critical = (target: string) =>
      snapshot.actions.some((a) => a.target === target && a.severity === "critical");
    return [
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
          { id: "reservations", label: t(SECTIONS.reservations), icon: "bookings", count: count("reservations"), critical: critical("reservations") },
          { id: "clients", label: t(SECTIONS.clients), icon: "clients" },
          { id: "blacklist", label: t(SECTIONS.blacklist), icon: "blacklist" },
        ],
      },
      {
        key: "money",
        label: lang === "fr" ? "Finance" : "المالية",
        items: [
          { id: "invoices", label: t(SECTIONS.invoices), icon: "invoices", count: count("invoices"), critical: critical("invoices") },
          { id: "maintenance", label: t(SECTIONS.maintenance), icon: "maintenance", count: count("maintenance") },
        ],
      },
      {
        key: "risk",
        label: lang === "fr" ? "Risques & conformité" : "المخاطر والامتثال",
        items: [
          { id: "sinistres", label: t(SECTIONS.sinistres), icon: "claims" },
          { id: "infractions", label: t(SECTIONS.infractions), icon: "infractions", count: count("infractions") },
          { id: "tasrih", label: t(SECTIONS.tasrih), icon: "tasrih" },
        ],
      },
      {
        key: "admin",
        label: lang === "fr" ? "Administration" : "الإدارة",
        items: [{ id: "settings", label: t(SECTIONS.settings), icon: "settings" }],
      },
    ];
  }, [lang, snapshot.actions]);

  const handleAction = (item: ActionItemData) => {
    const verb = t(item.actionLabel);
    setToast(
      lang === "fr"
        ? `« ${verb} » · ${localized(item.title, lang)} — action simulée dans cet aperçu`
        : `« ${verb} » · ${localized(item.title, lang)} — إجراء تجريبي`,
    );
  };

  const handleMovement = (row: MovementRow) => {
    setToast(
      lang === "fr"
        ? `${row.kind === "return" ? "Retour clôturé" : "Dossier ouvert"} · ${row.vehicle}`
        : `${row.vehicle} — إجراء تجريبي`,
    );
  };

  const handleCall = (row: MovementRow) => {
    setToast(lang === "fr" ? `Appel de ${row.client} (simulé)` : `اتصال بـ ${row.client} (تجريبي)`);
  };

  const handleNavigate = (tab: string) => {
    if (!(tab in SECTIONS)) return;
    if (tab === "dashboard") {
      setActiveTab("dashboard");
      return;
    }
    // En production, le module existe déjà : on quitte la coque cockpit.
    if (onNavigateModule) {
      onNavigateModule(tab);
      return;
    }
    setActiveTab(tab as CockpitTab);
    setToast(
      lang === "fr"
        ? `« ${SECTIONS[tab as CockpitTab][lang]} » sera branché dans la prochaine itération`
        : `« ${SECTIONS[tab as CockpitTab][lang]} » سيُدمج في المرحلة القادمة`,
    );
  };

  const handleSearchSelect = (entry: SearchIndexEntry) => {
    setToast(`${t({ fr: "Ouverture de", ar: "فتح" })} ${entry.label}`);
  };

  return (
    <div
      dir={dir}
      className={cn(
        "ck flex h-dvh overflow-hidden bg-ck-bg",
        theme === "dark" ? "dark text-ck-text" : "text-ck-text",
      )}
    >
      <Sidebar
        groups={groups}
        activeId={activeTab}
        collapsed={collapsed}
        brandSubtitle={t({ fr: "Gestion d’agence", ar: "إدارة الوكالة" })}
        onSelect={(id) => handleNavigate(id)}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        user={{ name: snapshot.user.fullName, role: t(snapshot.user.role) }}
        onSignOut={() => setToast(t({ fr: "Déconnexion simulée", ar: "خروج تجريبي" }))}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        navLabel={t({ fr: "Navigation principale", ar: "التنقل الرئيسي" })}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          section={t(SECTIONS[activeTab])}
          onOpenSearch={() => setSearchOpen(true)}
          searchPlaceholder={t({ fr: "Véhicule, client, plaque, facture…", ar: "مركبة، عميل، لوحة، فاتورة…" })}
          searchHint={t({ fr: "Recherche globale", ar: "بحث شامل" })}
          onOpenMobileNav={() => setMobileOpen(true)}
          right={
            <>
              <TopbarIconButton
                icon="notification"
                label={t({ fr: "Notifications", ar: "الإشعارات" })}
                badge={snapshot.actions.filter((a) => a.severity === "critical").length}
                onClick={() => setNotificationsOpen((open) => !open)}
              />
              <TopbarIconButton
                icon={theme === "dark" ? "themeLight" : "themeDark"}
                label={t({ fr: "Basculer le thème", ar: "تغيير المظهر" })}
                onClick={() => setTheme((value) => (value === "dark" ? "light" : "dark"))}
              />
              <button
                type="button"
                onClick={() => setLang((value) => (value === "fr" ? "ar" : "fr"))}
                aria-label={t({ fr: "العربية", ar: "Français" })}
                title={t({ fr: "العربية", ar: "Français" })}
                className="flex h-10 items-center gap-1.5 rounded-ck-md px-2 text-ck-meta font-medium text-ck-muted transition-colors hover:bg-ck-hover hover:text-ck-ink max-sm:h-11"
              >
                <span className="text-ck-sm">ع</span>
                <span className="hidden sm:inline">{lang === "fr" ? "العربية" : "Français"}</span>
              </button>
              <span className="mx-0.5 hidden h-5 w-px bg-ck-line sm:block" aria-hidden="true" />
              <button
                type="button"
                className="hidden items-center gap-2 rounded-ck-md py-1 pe-1 ps-1 transition-colors hover:bg-ck-hover sm:flex"
                onClick={() => setToast(t({ fr: "Profil : aperçu", ar: "الملف: معاينة" }))}
              >
                <span
                  aria-hidden="true"
                  className="flex size-7 items-center justify-center rounded-full border border-ck-line bg-ck-sunken text-[12px] font-semibold text-ck-text"
                >
                  AB
                </span>
                <span className="text-start leading-tight">
                  <span className="block max-w-[120px] truncate text-ck-meta font-medium text-ck-ink">
                    {snapshot.user.fullName}
                  </span>
                  <span className="block text-[12px] text-ck-subtle">
                    {t(snapshot.user.role)} · {snapshot.user.agency}
                  </span>
                </span>
              </button>
            </>
          }
        />

        <main className="ck-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] sm:px-5 lg:px-6 lg:py-6 lg:pb-8">
          <div className="mx-auto w-full max-w-[1320px]">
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
                setToast(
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
          </div>
        </main>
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
            onSelect: () => setToast(t({ fr: "Assistant de réservation", ar: "معالج الحجز" })),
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
            icon: "invoices",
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
          <div className="absolute end-3 top-14 w-[min(92vw,360px)] overflow-hidden rounded-ck-lg border border-ck-line bg-ck-surface shadow-ck-pop ck-rise sm:end-5">
            <div className="flex items-center justify-between border-b border-ck-line px-3.5 py-2.5">
              <p className="text-ck-sm font-medium text-ck-ink">
                {t({ fr: "Notifications", ar: "الإشعارات" })}
              </p>
              <span className="ck-num rounded-ck-xs bg-ck-danger-soft px-1.5 py-0.5 text-[12px] font-semibold text-ck-danger">
                {snapshot.actions.filter((a) => a.severity === "critical").length}
              </span>
            </div>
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
                      className="w-full px-3.5 py-2.5 text-start hover:bg-ck-hover"
                    >
                      <span className="flex items-center gap-1.5">
                        <CkIcon name="danger" size={13} className="shrink-0 text-ck-danger" />
                        <span className="truncate text-ck-meta font-medium text-ck-ink">
                          {localized(item.title, lang)}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-ck-subtle">
                        {localized(item.detail, lang)}
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
            <div className="flex justify-end border-t border-ck-line px-2 py-1.5">
              <CkButton
                size="sm"
                variant="ghost"
                onClick={() => {
                  setNotificationsOpen(false);
                  handleNavigate("reservations");
                }}
              >
                {t({ fr: "Tout voir", ar: "عرض الكل" })}
              </CkButton>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 start-1/2 z-[80] -translate-x-1/2 rounded-ck-md border border-ck-line bg-ck-inverse px-3.5 py-2 text-ck-meta font-medium text-ck-surface shadow-ck-pop ck-rise rtl:translate-x-1/2"
        >
          {toast}
        </div>
      ) : null}
    </div>
  );
}
