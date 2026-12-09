"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "@/components/ui/card";
import { AppIcon } from "@/components/shared/app-icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { backupTables } from "@/lib/backup-catalog";
import { FUSEAU_MAROC } from "@/lib/date-maroc";

const KEY = "red-cars:last-full-backup";
const EVENT = "red-cars:backup-completed";
function subscribe(listener: () => void) {
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}
const serverSnapshot = () => "";

export function BackupExportTab({ userId }: { userId: string }) {
  const { lang, t } = useI18n();
  const ar = lang === "ar";
  const storageKey = KEY + ":" + userId;
  const saved = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(storageKey) ?? ""; } catch { return ""; }
  }, serverSnapshot);
  const [sessionBackup, setSessionBackup] = useState("");
  const [key, setKey] = useState<string>(backupTables[0][0]);
  const [supabaseEmail, setSupabaseEmail] = useState("");
  const [supabasePassword, setSupabasePassword] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const busy = useRef(false);
  const [working, setWorking] = useState("");
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);
  const table = backupTables.find(item => item[0] === key)!;
  const last = Math.max(Date.parse(saved) || 0, Date.parse(sessionBackup) || 0);
  const stale = last > 0 && Date.now() - last > 7 * 24 * 60 * 60 * 1000;

  function errorMessage(code?: string, status?: number) {
    if (code === "AUTH_NETWORK") return t("backup.auth_network");
    if (code === "AUTH_CONFIG") return t("backup.auth_config");
    if (code === "AUTH_INVALID") return t("backup.auth_invalid");
    if (code === "AUTH_AGENCY") return t("backup.auth_agency");
    if (code === "RLS") return t("backup.rls");
    if (code === "MISSING") return t("backup.missing");
    if (code === "VOLUME") return t("backup.volume");
    if (code === "CELL") return t("backup.cell");
    if (code === "INVALID") return t("backup.invalid");
    if (code === "COUNT") return t("backup.count");
    if (status === 401 || status === 403) return t("backup.permission");
    return t("backup.failed");
  }

  async function download(full: boolean) {
    if (busy.current) return;
    if (!full && (from || to) && (!from || !to || from > to)) {
      setFeedback({ error: true, text: errorMessage("INVALID") });
      return;
    }
    if (!!supabaseEmail !== !!supabasePassword) {
      setFeedback({ error: true, text: t("backup.auth_invalid") });
      return;
    }
    busy.current = true;
    setFeedback(null);
    setWorking(full ? t("backup.preparing") :
      t("backup.exporting") + (ar ? table[3] : table[2]));
    try {
      const res = await fetch("/api/backup/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ table: full ? "all" : key, ...(!full && from && to ? { from, to } : {}),
          ...(supabaseEmail && supabasePassword ? { credentials: { email: supabaseEmail, password: supabasePassword } } : {}) }),
      });
      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        const names = backupTables.filter(row => Array.isArray(detail.tables) && detail.tables.includes(row[0]))
          .map(row => ar ? row[3] : row[2]);
        setFeedback({ error: true, text: errorMessage(detail.code, res.status) + (names.length ? " " + names.join(ar ? "، " : ", ") : "") });
        return;
      }
      const filename = res.headers.get("Content-Disposition")?.match(/filename="([\w.-]+\.xlsx)"/)?.[1];
      if (!filename || res.headers.get("Content-Type") !== "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
        throw new Error("Invalid attachment");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      let text = t("backup.download_started") + filename;
      if (full) {
        const now = new Date().toISOString();
        setSessionBackup(now);
        try {
          localStorage.setItem(storageKey, now);
          window.dispatchEvent(new Event(EVENT));
        } catch {
          text += t("backup.unsaved");
        }
      }
      setFeedback({ error: false, text });
    } catch {
      setFeedback({ error: true, text: t("backup.network") });
    } finally {
      setSupabasePassword("");
      busy.current = false;
      setWorking("");
    }
  }

  return (
    <Card>
      <CardHeader className="gap-2">
        <CardTitle className="text-base">{t("backup.title")}</CardTitle>
        <CardDescription>{t("backup.subtitle")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="rounded-lg bg-warning-bg p-3 text-sm text-warning">
          {t("backup.privacy")}
        </p>
        <fieldset disabled={!!working} className="space-y-3 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-medium">{t("backup.auth_legend")}</legend>
          <p className="text-sm text-muted-foreground">{t("backup.auth_help")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="backup-auth-email">{t("backup.auth_email")}</Label>
              <Input id="backup-auth-email" type="email" autoComplete="username" dir="ltr" value={supabaseEmail} onChange={e => setSupabaseEmail(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="backup-auth-password">{t("backup.auth_password")}</Label>
              <Input id="backup-auth-password" type="password" autoComplete="current-password" dir="ltr" value={supabasePassword} onChange={e => setSupabasePassword(e.target.value)} /></div>
          </div>
        </fieldset>
        <Button disabled={!!working} className="min-h-11 w-full whitespace-normal sm:w-auto" onClick={() => void download(true)}>
          <AppIcon name="download" size="sm" /> {t("backup.download")}
        </Button>
        <p className="text-sm text-muted-foreground">
          {last ? <>{t("backup.last")}
            <time dateTime={new Date(last).toISOString()}>{new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-MA", {
              dateStyle: "medium", timeStyle: "short", timeZone: FUSEAU_MAROC,
            }).format(last)}</time></> : t("backup.no_last")}
        </p>
        {stale && <p className="rounded-lg bg-warning-bg p-3 text-sm text-warning">{t("backup.stale")}</p>}
        <form className="space-y-3 border-t border-border pt-4" onSubmit={e => { e.preventDefault(); void download(false); }}>
          <div className="space-y-2">
            <Label htmlFor="backup-table">{t("backup.table")}</Label>
            <select id="backup-table" className="block min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={key} disabled={!!working} onChange={e => { setKey(e.target.value); setFrom(""); setTo(""); }}>
              {backupTables.map(item => <option key={item[0]} value={item[0]}>{ar ? item[3] : item[2]}</option>)}
            </select>
          </div>
          {table[4] && <fieldset className="space-y-2" disabled={!!working}>
            <legend className="mb-2 text-sm font-medium">{ar ? "الفترة حسب تاريخ " + table[3] + " (اختيارية)" : table[5] + " (facultatif)"}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2"><Label htmlFor="backup-from">{t("backup.from")}</Label><Input id="backup-from" type="date" dir="ltr" value={from} onChange={e => setFrom(e.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="backup-to">{t("backup.to")}</Label><Input id="backup-to" type="date" dir="ltr" value={to} onChange={e => setTo(e.target.value)} /></div>
            </div>
          </fieldset>}
          <Button type="submit" disabled={!!working} variant="outline" className="min-h-11 w-full sm:w-auto">{t("backup.targeted")}</Button>
        </form>
        {working && <div role="status" className="space-y-2 text-sm"><p id="backup-progress-label">{working}</p><progress aria-labelledby="backup-progress-label" className="h-2 w-full" /></div>}
        {feedback && <p role={feedback.error ? "alert" : "status"} className="break-words rounded-lg border border-border bg-surface-card p-3 text-sm">{feedback.text}</p>}
      </CardContent>
    </Card>
  );
}
