"use client";

import { Plus, RefreshCw } from "lucide-react";
import { formatCount, greetingFirst } from "@/lib/cockpit/dashboard-cockpit";
import type { DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";

/** Format de date unique partout dans le tableau de bord (ex. « 12 nov. 2026 »). */
export function formatDashboardDate(date: Date, lang: Locale): string {
  return new Intl.DateTimeFormat(lang === "fr" ? "fr-MA" : "ar-MA", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Casablanca",
  }).format(date);
}

/** Construit UNE phrase de situation factuelle depuis les données réelles du snapshot. */
export function buildSituationSentence(snapshot: DashboardSnapshot, lang: Locale): string {
  const parts: string[] = [];
  const lateReturns = snapshot.actions.filter((a) => a.kind === "late_return").length;
  const unpaid = snapshot.actions.filter((a) => a.kind === "unpaid").length;
  const soonDoc = snapshot.actions
    .filter((a) => a.kind === "document" && typeof a.inDays === "number")
    .sort((a, b) => (a.inDays ?? 999) - (b.inDays ?? 999))[0];
  const claims = snapshot.actions.filter((a) => a.kind === "claim").length;

  if (lateReturns > 0) {
    parts.push(
      lang === "fr"
        ? `${formatCount(lateReturns)} retour${lateReturns > 1 ? "s" : ""} en retard`
        : `${formatCount(lateReturns)} إرجاع متأخر`,
    );
  }
  if (unpaid > 0) {
    parts.push(
      lang === "fr"
        ? `${formatCount(unpaid)} impayé${unpaid > 1 ? "s" : ""} à encaisser`
        : `${formatCount(unpaid)} دفعة مستحقة`,
    );
  }
  if (soonDoc && typeof soonDoc.inDays === "number") {
    if (soonDoc.inDays < 0) {
      parts.push(
        lang === "fr"
          ? `1 document expiré depuis ${formatCount(-soonDoc.inDays)} j`
          : `وثيقة منتهية منذ ${formatCount(-soonDoc.inDays)} يومًا`,
      );
    } else if (soonDoc.inDays === 0) {
      parts.push(lang === "fr" ? "1 document expire aujourd’hui" : "وثيقة تنتهي اليوم");
    } else {
      parts.push(
        lang === "fr"
          ? `1 document expire dans ${formatCount(soonDoc.inDays)} j`
          : `وثيقة تنتهي خلال ${formatCount(soonDoc.inDays)} يومًا`,
      );
    }
  } else if (claims > 0) {
    parts.push(
      lang === "fr"
        ? `${formatCount(claims)} sinistre${claims > 1 ? "s" : ""} ouvert${claims > 1 ? "s" : ""}`
        : `${formatCount(claims)} حادث مفتوح`,
    );
  }

  if (parts.length === 0) {
    return lang === "fr"
      ? "Aucune urgence en cours · activité nominale."
      : "لا توجد حالات طارئة · النشاط مستقر.";
  }
  return parts.slice(0, 3).join(" · ");
}

export function DispatchHero({
  snapshot,
  lang,
  loading,
  error,
  refreshing,
  onRefresh,
  onNew,
}: {
  snapshot: DashboardSnapshot;
  lang: Locale;
  status?: string;
  tone?: string;
  loading?: boolean;
  error?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onNew?: () => void;
  children?: React.ReactNode;
}) {
  const now = new Date(snapshot.now);
  const dateStr = formatDashboardDate(now, lang);
  const situation = buildSituationSentence(snapshot, lang);

  return (
    <header className="r4-command-band" aria-labelledby="dispatch-title">
      <div className="r4-command-copy">
        <div className="r4-command-meta">
          <span>{snapshot.user.agency || "AHMED RED CARS"}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={snapshot.now}>{dateStr}</time>
        </div>
        <h1 id="dispatch-title" className="r4-heading r4-command-title">
          {snapshot.user.firstName
            ? greetingFirst(snapshot.user.firstName, now, lang)
            : lang === "fr"
              ? "Tableau de bord"
              : "لوحة التحكم"}
        </h1>
        {!loading && !error && <p className="r4-situation-line">{situation}</p>}
      </div>

      <div className="r4-command-actions">
        {onNew && (
          <button type="button" className="r4-btn-primary" onClick={onNew}>
            <Plus size={16} aria-hidden="true" />
            <span>{lang === "fr" ? "Nouvelle réservation" : "حجز جديد"}</span>
          </button>
        )}
        {onRefresh && (
          <button
            type="button"
            className="r4-btn-neutral"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label={lang === "fr" ? "Actualiser les données" : "تحديث البيانات"}
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : undefined} aria-hidden="true" />
          </button>
        )}
      </div>
    </header>
  );
}
