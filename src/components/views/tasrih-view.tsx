"use client";

/** Préparation manuelle : déclaration préalable ou avis de contravention.
 * Les documents et les statuts existants restent soumis aux mêmes permissions.
 */

import { useState } from "react";
import { AppIcon, type AppIconName } from "@/components/shared/app-icon";
import {
  TASRIH_PORTAL_URL,
  TASRIH_UNSYNCED_NOTICE,
  TASRIH_UNSYNCED_NOTICE_AR,
} from "@/lib/tasrih/pre-declaration";
import { useI18n } from "@/lib/i18n";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageShell } from "@/components/ui/PageShell";
import { AppHeader, PageHeaderBanner } from "@/components/shared/app-header";
import { TasrihDeclarationsView } from "@/components/views/tasrih-declarations-view";
import { TasrihInfractionView } from "@/components/views/tasrih-infraction-view";

export function TasrihView({ canViewReservations }: { canViewReservations: boolean }) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const [tab, setTab] = useState<"declarations" | "notice">("declarations");
  // URL du portail réglée dans les paramètres Tasrih (remontée par l'onglet
  // Déclarations, qui charge les paramètres) : le bouton d'en-tête mobile la
  // reprend, sans second chargement.
  const [portalUrl, setPortalUrl] = useState<string>(TASRIH_PORTAL_URL);

  const tabs = [
    {
      id: "declarations" as const,
      label: ar ? "التصاريح المسبقة" : "Déclarations préalables",
      mobileLabel: ar ? "تصريح مسبق" : "Déclaration",
      icon: "tasrih" as AppIconName,
    },
    {
      id: "notice" as const,
      label: ar ? "إشعار مخالفة" : "Avis de contravention",
      mobileLabel: ar ? "مخالفة" : "Contravention",
      icon: "attention" as AppIconName,
    },
  ];

  const headerSubtitle = ar ? "إدارة الإجراءات اليدوية والوثائق الخاصة بالبوابة" : "Gestion des procédures manuelles et documents du portail";
  const declarationsSubtitle = ar ? TASRIH_UNSYNCED_NOTICE_AR : TASRIH_UNSYNCED_NOTICE;
  const isDeclarations = tab === "declarations";

  return (
    <PageShell
      className="tasrih-surface-view"
      dir={ar ? "rtl" : "ltr"}
      header={<>
        <div className="contents lg:hidden">
          <AppHeader
            variant="page"
            title="Tasrih-Saeq"
            // Mobile, onglet Déclarations : statut non synchronisé (2 lignes max)
            // + « Ouvrir le portail » dans la rangée d'actions de l'en-tête.
            subtitle={isDeclarations ? declarationsSubtitle : headerSubtitle}
            subtitleClassName={isDeclarations ? "line-clamp-2" : undefined}
            mobileActions={
              isDeclarations ? (
                <a
                  href={portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-1.5 rounded-full border border-border bg-surface-card px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-hover active:bg-border/60"
                >
                  <AppIcon name="external-link" size="sm" />
                  {ar ? "فتح البوابة" : "Ouvrir le portail"}
                </a>
              ) : undefined
            }
            className="max-lg:mt-1"
          />
        </div>
        <div className="hidden lg:contents">
          <PageHeaderBanner title="Tasrih-Saeq" subtitle={headerSubtitle} />
        </div>
      </>}
    >
      <Tabs value={tab} onValueChange={(value) => setTab(value as "declarations" | "notice")}>
        {/* Mobile : segmented control pleine largeur (2 options égales, h-11).
            Ordinateur : onglets d'origine, inchangés. */}
        <TabsList
          className="dispatch-compliance-tabs h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit max-lg:mx-1 max-lg:grid max-lg:min-h-11 max-lg:grid-cols-2 max-lg:gap-0 max-lg:rounded-full max-lg:bg-surface-hover max-lg:p-1"
          aria-label={ar ? "أقسام Tasrih-Saeq" : "Sections Tasrih-Saeq"}
        >
          {tabs.map(({ id, label, mobileLabel, icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              aria-label={label}
              className="min-h-11 flex-none max-lg:h-11 max-lg:min-h-11 max-lg:w-full max-lg:rounded-full max-lg:text-ck-muted max-lg:hover:text-ck-muted max-lg:data-[state=active]:bg-surface-card max-lg:data-[state=active]:text-ink max-lg:data-[state=active]:shadow-sm dark:max-lg:data-[state=active]:shadow-none max-lg:data-[state=active]:hover:bg-surface-hover max-lg:data-[state=active]:hover:text-ink"
            >
              <AppIcon name={icon} size="sm" />
              <span className="sm:hidden">{mobileLabel}</span><span className="hidden sm:inline">{label}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="declarations" className="pt-2"><TasrihDeclarationsView canViewReservations={canViewReservations} onPortalUrl={setPortalUrl} /></TabsContent>
        <TabsContent value="notice" className="pt-2"><TasrihInfractionView portalUrl={portalUrl} /></TabsContent>
      </Tabs>
    </PageShell>
  );
}
