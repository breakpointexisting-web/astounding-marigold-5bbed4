"use client";

import { useEffect, useLayoutEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, Check, Clock3, RefreshCw, TriangleAlert, X } from "lucide-react";
import { formatCount, greetingFirst, localized, todayLabel } from "@/lib/cockpit/dashboard-cockpit";
import type { ActionItemData, DashboardSnapshot, Locale } from "@/lib/cockpit/dashboard-types";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import { deadlineDays, nextMovement, selectHeroAlerts } from "./hero-selectors";
import "./forest-hero.css";

type Movement = "departures" | "returns";
type Props = {
  snapshot: DashboardSnapshot; lang: Locale; actions: ActionItemData[];
  loading?: boolean; error?: boolean; refreshing?: boolean; stale?: boolean; canSeeMovements: boolean;
  onRefresh?: () => void | Promise<void>; onNew?: () => void; onMovement: (tab: Movement) => void;
  onAction: (item: ActionItemData) => void; onAll: () => void; children?: ReactNode;
};
const labels = {
  late_return: ["Retard", "تأخير"], document: ["Document", "وثيقة"], unpaid: ["Impayé", "غير مؤدى"],
  maintenance: ["Atelier", "ورشة"], claim: ["Sinistre", "حادث"], infraction: ["Infraction", "مخالفة"],
};

export function DispatchHero({ snapshot, lang, actions, loading, error, refreshing, stale, canSeeMovements,
  onRefresh, onNew, onMovement, onAction, onAll, children }: Props) {
  const fr = lang === "fr", now = new Date(snapshot.now), failed = Boolean(error || stale);
  const root = useRef<HTMLElement>(null), dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<ActionItemData>();
  const [success, setSuccess] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const lastActions = useRef(actions);
  const id = useId();
  const alertGroup = useRef<HTMLDivElement>(null);
  const previousGroup = useRef<{ width: number; viewport: number } | null>(null);
  useLayoutEffect(() => {
    const group = alertGroup.current;
    if (!group) return;
    const width = group.offsetWidth, viewport = root.current?.clientWidth ?? 0;
    const previous = previousGroup.current;
    previousGroup.current = { width, viewport };
    if (!previous || previous.viewport !== viewport || previous.width <= width || loading || failed ||
        document.hidden || root.current?.dataset.paused === "true" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Collapse only the outline. Removed record content and focus targets vanish
    // immediately; adjacent controls and the rows below keep their positions.
    group.style.setProperty("--retired-width", (previous.width - width) + "px");
    const animation = group.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
      { duration: 160, easing: "ease-out", pseudoElement: "::after" });
    return () => animation.cancel();
  }, [actions, loading, failed]);
  useEffect(() => {
    const el = root.current; if (!el) return;
    let visible = true;
    const sync = () => { el.dataset.paused = String(document.hidden || !visible); };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
    observer.observe(el); document.addEventListener("visibilitychange", sync); sync();
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", sync); };
  }, []);
  useEffect(() => {
    if (!success) return;
    const timer = window.setTimeout(() => setSuccess(false), 550);
    return () => clearTimeout(timer);
  }, [success]);
  useEffect(() => {
    if (loading || failed || snapshot.warnings?.some(k => k.startsWith("actions."))) return;
    const removed = lastActions.current.find(a => !actions.some(current => current.id === a.id));
    lastActions.current = actions;
    const timer = window.setTimeout(() => setAnnouncement(removed
      ? (fr ? "Alerte retirée : " : "أُزيل التنبيه: ") + localized(removed.title, lang) : ""), 0);
    return () => clearTimeout(timer);
  }, [actions, failed, loading, fr, lang, snapshot.warnings]);
  const retry = async () => {
    if (!onRefresh) return;
    setSuccess(false);
    // CockpitLive resolves after it has committed the snapshot or the failure to its state.
    await onRefresh();
    setSuccess(true);
  };
  const isDemo = snapshot.source === "demo";
  const alerts = selectHeroAlerts(actions, snapshot);
  const remaining = actions.length - alerts.length;
  const partial = snapshot.warnings?.some(k => k.startsWith("actions."));
  const unavailable = fr ? "Données indisponibles" : "البيانات غير متاحة";
  const pending = Boolean(refreshing || loading);
  const refreshName = failed ? (fr ? "Réessayer" : "إعادة المحاولة") : (fr ? "Actualiser les données" : "تحديث البيانات");
  return <section ref={root} className="forest-hero" data-paused="true" aria-labelledby="dispatch-title" aria-busy={pending}>
    <div className="forest-beam" aria-hidden="true"/>
    <div className="forest-scene" aria-hidden="true">
      <div className="forest-aurora"><i/><i/><i/></div><div className="forest-grid"/><div className="forest-light"/>
      <div className="forest-bay">
        <svg viewBox="0 0 420 180" preserveAspectRatio="none" fill="none">
          {/* Recessed wall panels. The light ends at the floor joint behind the wheels. */}
          <path className="bay-wall" d="M38 0h54l69 103v39h-26v-29z M122 0h44l58 86v39h-20V94z M200 0h32l47 69v36h-15V77z"/>
          <path className="bay-seams" d="m38 0 97 113v29m-43-142 69 103v39M122 0l82 94v31m-38-125 58 86v39M200 0l64 77v28m-32-105 47 69v36"/>
          <path className="bay-lamps" d="m71 17 63 78m22-78 46 56m29-59 33 41"/>
        </svg>
      </div>
      <div className="forest-car"><span className="forest-plinth"/><div className="forest-reflection"/><img src="/studio/tucson-atlas.webp" alt="" width="856" height="385" fetchPriority="high"/><i/></div>
      <div className="forest-shade"/><div className="forest-grain"/>
    </div>
    <div className="forest-top">
      <span className="forest-date"><i/>{snapshot.user.agency && <><bdi>{snapshot.user.agency.trim()}</bdi> · </>}{todayLabel(now,lang)}</span>
      {children}
    </div>
    <div className="forest-title"><h1 id="dispatch-title">{fr ? "Centre de pilotage" : "مركز القيادة"}</h1>
      <p>{greetingFirst(snapshot.user.firstName,now,lang)}</p></div>
    <div className="forest-controls"><div className="forest-primary">
      {onNew && <button type="button" className="forest-cta" onClick={onNew}>{fr ? "Nouvelle réservation" : "حجز جديد"} <ArrowUpRight size={16}/></button>}
      {onRefresh && <button type="button" className="forest-refresh" disabled={pending} data-refreshing={Boolean(refreshing)} aria-label={refreshName} title={refreshName} onClick={retry}>
        {success && !failed ? <Check size={17}/> : <RefreshCw size={17}/>}</button>}
    </div>
    <div className="forest-rail" data-stale={!!stale}>
      {canSeeMovements && <div className="forest-group" role="group" aria-label={fr ? "Mouvements du jour" : "حركات اليوم"}>
        {(["departures","returns"] as const).map((tab) => {
          const dep = tab === "departures", Icon = dep ? ArrowUp : ArrowDown, n = snapshot.todayCounts?.[tab];
          const label = (dep ? ["Départs","المغادرات"] : ["Retours","الإرجاعات"])[fr?0:1];
          const next = nextMovement(snapshot.movements[tab], n, now);
          const time = next && new Intl.DateTimeFormat("fr-MA",{timeZone:"Africa/Casablanca",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(next.at));
          const meaning = n == null ? label+" · "+unavailable : fr ? `${n} ${dep?"départ":"retour"}${n>1?"s":""} prévu${n>1?"s":""} aujourd’hui` : `${label} المتوقعة اليوم: ${n}`;
          return <a href="#ck-activity-title" key={tab} className="forest-cell" data-zero={!n} aria-disabled={loading || error || undefined}
            aria-label={meaning+(time?" · "+time:"")} onClick={e=>{if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault();if(!loading && !error)onMovement(tab);}}>
            <i><Icon size={14}/></i><span><strong dir="ltr">{loading ? "…" : n == null ? "—" : formatCount(n)}</strong>
            <small>{label}{time && <> · <bdi>{time}</bdi></>}</small></span></a>;
        })}
      </div>}
      <div ref={alertGroup} className="forest-group forest-alerts" role="group" aria-label={fr?"Alertes à traiter":"تنبيهات للمعالجة"}>
        {failed ? <button type="button" className="forest-cell" disabled={pending || !onRefresh} onClick={retry}><i><RefreshCw size={14}/></i><span>{unavailable}<small>{fr?"Réessayer":"إعادة المحاولة"}</small></span></button> :
        loading ? <span className="forest-skeleton" aria-label={fr?"Chargement":"جار التحميل"}/> :
        !actions.length && !partial ? <span className="forest-cell forest-ok"><i><Check size={15}/></i>{fr?"Aucune alerte":"لا تنبيهات"}</span> : null}
        {!loading && (!error || stale) && alerts.map(a=>{
          const title=localized(a.title,lang), [subject,documentType] = title.split(" · ");
          const label=(a.kind==="document" && documentType ? documentType : labels[a.kind][fr?0:1])+" · "+subject;
          const days=Math.abs(deadlineDays(a)!), duration=days+(fr?" j":" ي"), Icon=a.severity==="critical"?TriangleAlert:Clock3;
          const severity=a.severity==="critical"?(fr?"Critique":"حرج"):(fr?"À surveiller":"للمتابعة");
          return <Tooltip key={a.id}><TooltipTrigger asChild><button type="button" className="forest-cell forest-alert" data-severity={a.severity} disabled={failed}
            aria-label={severity+" · "+duration+" · "+title}
            onClick={()=>{if(isDemo){setDetail(a);dialog.current?.showModal();}else onAction(a);}}>
            <i><Icon size={14}/></i><span><strong>{duration}</strong><small>{label}</small></span></button></TooltipTrigger><TooltipContent side="top" sideOffset={6}><bdi>{severity} · {title}</bdi></TooltipContent></Tooltip>;
        })}
        {!loading && !failed && partial && <span className="forest-cell">{unavailable}</span>}
        {!loading && !failed && remaining>0 && <button className="forest-more" type="button" onClick={onAll} aria-label={fr?`Voir toute la liste, ${remaining} autres alertes`:`عرض القائمة، ${remaining} تنبيهات أخرى`}><bdi>+{formatCount(remaining)}</bdi></button>}
      </div>
    </div></div>
    <span role="status" className="sr-only">{failed ? unavailable : announcement || (success ? (fr?"Données actualisées":"تم تحديث البيانات") : "")}</span>
    {isDemo && <dialog ref={dialog} className="forest-dialog" aria-labelledby={id}><button type="button" autoFocus aria-label={fr?"Fermer":"إغلاق"} onClick={()=>dialog.current?.close()}><X size={18}/></button>
      <h2 id={id}>{detail && localized(detail.title,lang)}</h2><p>{detail && localized(detail.detail,lang)}</p></dialog>}
  </section>;
}
