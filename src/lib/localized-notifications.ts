import { MAINTENANCE_TYPES } from "@/lib/constants";
import { translate, type Lang } from "@/lib/i18n";
import { localizedCreatedAt, localizedTimeAgo } from "@/lib/localized-notification-dates";
import type { AppNotification } from "@/lib/notifications";

const isolate = (value: string) => `\u2068${value}\u2069`;
const fixedTitles: Record<string, string> = {
  "Nouvelle réservation à confirmer": "notification.new_pending",
  "Nouvelle réservation": "notification.new",
  "Réservation en attente de confirmation": "notification.pending",
  "Départ aujourd'hui": "notification.departure_today",
  "Départ imminent": "notification.departure_soon",
  "Contrat non signé": "notification.signature_missing",
  "Maintenance à effectuer aujourd'hui": "notification.maintenance_today",
  "Déclaration de sinistre en retard": "notification.claim_late",
  "Déclaration de sinistre à envoyer aujourd'hui": "notification.claim_today",
};

function duration(value: string): string {
  if (value === "moins d'une minute") return "أقل من دقيقة";
  const match = /^(\d+) (min|h|j)$/.exec(value);
  if (!match) return value;
  const unit = match[2] === "min" ? "minute" : match[2] === "h" ? "hour" : "day";
  return new Intl.NumberFormat("ar-MA-u-nu-latn", { style: "unit", unit, unitDisplay: "long" }).format(Number(match[1]));
}

function title(value: string): string {
  if (Object.hasOwn(fixedTitles, value)) return translate(fixedTitles[value], "ar");
  const relative: [RegExp, string][] = [
    [/^Retour en retard de (.+)$/, "notification.return_late"],
    [/^Retour dans (.+)$/, "notification.return_in"],
    [/^Maintenance en retard de (.+)$/, "notification.maintenance_late"],
    [/^Maintenance dans (.+)$/, "notification.maintenance_in"],
  ];
  for (const [pattern, key] of relative) {
    const match = pattern.exec(value);
    if (match) return translate(key, "ar").replace("{duration}", duration(match[1]));
  }
  const counts: [RegExp, string][] = [
    [/^(\d+) réservations? impayées?$/, "notification.unpaid_count"],
    [/^(\d+) infractions? à traiter$/, "notification.infraction_count"],
    [/^Déclaration de sinistre en retard de (\d+) j$/, "notification.claim_late_days"],
    [/^Déclaration de sinistre sous (\d+) j ouvrables?$/, "notification.claim_in_days"],
  ];
  for (const [pattern, key] of counts) {
    const match = pattern.exec(value);
    if (match) return translate(key, "ar").replace("{count}", match[1]);
  }
  return value;
}

function dateLabel(value: string): string {
  const prefixes: [string, string][] = [
    ["Départ le ", "notification.departure_date"],
    ["Retour prévu le ", "notification.return_date"],
    ["Départ du ", "notification.start_date"],
    ["Prévue le ", "notification.planned_date"],
    ["Échéance assureur le ", "notification.insurer_deadline"],
  ];
  for (const [prefix, key] of prefixes) if (value.startsWith(prefix)) {
    return translate(key, "ar").replace("{date}", isolate(value.slice(prefix.length)));
  }
  return value;
}

function periodLabel(value: string | null): string | null {
  if (!value) return value;
  const match = /^Du (.+) au (.+) · (\d+) j$/.exec(value);
  return match ? translate("notification.period", "ar")
    .replace("{start}", isolate(match[1])).replace("{end}", isolate(match[2]))
    .replace("{duration}", duration(`${match[3]} j`)) : value;
}

/** Les chaînes structurées connues sont présentées en arabe ; les données libres restent intactes. */
export function localizeNotification(item: AppNotification, lang: Lang): AppNotification {
  if (lang === "fr") return item;
  let subject = item.subject;
  let detail = item.detail;
  if (subject === "Encaissements en attente") subject = translate("notification.payments_pending", lang);
  if (subject === "Dossiers ouverts") subject = translate("notification.open_cases", lang);
  if (detail === "Montant à encaisser") detail = translate("notification.to_collect", lang);
  if (detail === "Identification du conducteur, tasrih ou paiement en attente") detail = translate("notification.infraction_detail", lang);
  if (detail.startsWith("Total dû ")) detail = translate("notification.total_due", lang).replace("{amount}", isolate(detail.slice("Total dû ".length)));
  if (item.kind === "departure_soon") {
    const endings: Record<string, string> = { "À confirmer": "notification.to_confirm", "Confirmée": "rstatus.confirmed" };
    for (const [ending, key] of Object.entries(endings)) if (detail.endsWith(` · ${ending}`)) {
      detail = detail.slice(0, -ending.length) + translate(key, lang);
    }
  }
  if (item.kind === "signature_missing") detail = detail.replace(/ · location en cours$/, ` · ${translate("notification.rental_active", lang)}`);
  if (item.kind === "maintenance_overdue" || item.kind === "maintenance_soon") {
    for (const [key, entry] of Object.entries(MAINTENANCE_TYPES)) {
      if (detail === entry.label || detail.startsWith(`${entry.label} · `)) {
        detail = translate(`maintenance_type.${key}`, lang) + detail.slice(entry.label.length);
        break;
      }
    }
  }
  if (item.kind === "sinistre_deadline") {
    detail = detail.replace(/(^| · )Sinistre du (.+)$/, (_, separator: string, date: string) =>
      separator + translate("notification.claim_date", lang).replace("{date}", isolate(date)));
  }
  const driver = item.secondDriverLabel?.match(/^Deuxième conducteur : (.*) \(CIN\/Passeport : (.*), Permis : (.*)\)$/);
  const secondDriverLabel = driver ? translate("notification.second_driver", lang)
    .replace("{name}", isolate(driver[1])).replace("{id}", isolate(driver[2])).replace("{licence}", isolate(driver[3])) : item.secondDriverLabel;
  return {
    ...item, title: title(item.title), subject, detail, secondDriverLabel,
    dateLabel: item.kind === "reservation_new" || item.kind === "reservation_pending"
      ? localizedCreatedAt(item.occurredAt, lang)
      : item.kind === "payment_unpaid" || item.kind === "infraction_action"
        ? translate(item.kind === "payment_unpaid" ? "notification.latest_invoice" : "notification.latest_infraction", lang)
          .replace("{age}", localizedTimeAgo(item.occurredAt, lang))
        : dateLabel(item.dateLabel),
    periodLabel: periodLabel(item.periodLabel),
  };
}
