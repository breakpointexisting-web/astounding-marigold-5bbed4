"use client";

import { useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n";
import { dateDuJourMaroc } from "@/lib/date-maroc";

// A date suggestion is presentation only: no field or filter is changed.
function subscribeToday(notify: () => void) {
  const timer = window.setInterval(notify, 60_000);
  return () => window.clearInterval(timer);
}

const serverDay = () => "";

export function DateSuggestionText() {
  const today = useSyncExternalStore(subscribeToday, dateDuJourMaroc, serverDay);
  const { lang } = useI18n();
  const display = today ? today.split("-").reverse().join("/") : "";
  return <>{lang === "ar" ? "مقترح اليوم" : "Auj. proposé"}{display && <> : <bdi dir="ltr">{display}</bdi></>}</>;
}
