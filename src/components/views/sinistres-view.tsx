"use client";

import { DeleteDraftButton } from "@/components/shared/delete-draft-button";

import { DetailOverview } from "@/components/shared/detail-overview";

import { RegisterOverview } from "@/components/shared/register-overview";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { DateSuggestionText } from "@/components/ui/date-suggestion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/ui/PageShell";
import { AppHeader, PageHeaderBanner } from "@/components/shared/app-header";
import { useNavigationReady } from "@/components/shared/navigation-readiness";
import { AppIcon } from "@/components/shared/app-icon";
import { IconTile } from "@/components/shared/icon-tile";
import { StatusBadge } from "@/components/shared/badges";
import { SectionResults, SectionLoadError } from "@/components/shared/section-results";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { PlateBadge } from "@/components/cockpit/ck-primitives";
import type { StatusTone } from "@/components/shared/icon-tile";
import { FilterSheet } from "@/components/shared/filter-sheet";
import { cn } from "@/lib/utils";
import { localizeApiError, useI18n } from "@/lib/i18n";
import { canModify } from "@/lib/permissions";
import { formatMAD } from "@/lib/format";
import { SinistreCreateDialog } from "@/components/views/sinistre-create-dialog";
import { SinistreDeadlineBanner, SinistreDeadlineChip, evaluerDelaiSinistre } from "@/components/views/sinistre-deadline";
import { SinistreDeclarationWizard } from "@/components/views/sinistre-declaration-wizard";
import { SinistreDocumentsSection } from "@/components/views/sinistre-documents-section";
import { SinistreConstatDialog } from "@/components/views/sinistre-constat-dialog";

const STATUSES = ["brouillon","declare_assureur","expertise","reparation","indemnise","cloture","litige","refuse"] as const;
const STATUS: Record<string, { fr: string; ar: string; cls: string }> = {
  brouillon: { fr: "Brouillon", ar: "مسودة", cls: "tone-neutral" },
  declare_assureur: { fr: "Déclaré à l'assureur", ar: "مُصرّح به لدى شركة التأمين", cls: "tone-info" },
  expertise: { fr: "Expertise en cours", ar: "الخبرة جارية", cls: "tone-warning" },
  reparation: { fr: "En réparation", ar: "قيد الإصلاح", cls: "tone-warning" },
  indemnise: { fr: "Indemnisé", ar: "تم التعويض", cls: "tone-success" },
  cloture: { fr: "Clôturé", ar: "مغلق", cls: "tone-neutral" },
  litige: { fr: "Litige (ACAPS/tribunal)", ar: "نزاع (هيئة مراقبة التأمينات/المحكمة)", cls: "tone-danger" },
  refuse: { fr: "Refusé", ar: "مرفوض", cls: "tone-danger" },
};
const TYPES: Record<string, { fr: string; ar: string }> = {
  collision: { fr: "Collision", ar: "اصطدام" }, vol: { fr: "Vol", ar: "سرقة" }, incendie: { fr: "Incendie", ar: "حريق" },
  bris_glace: { fr: "Bris de glace", ar: "كسر الزجاج" }, dommage_corporel: { fr: "Dommage corporel", ar: "أضرار جسدية" }, vandalisme: { fr: "Vandalisme", ar: "تخريب" },
};
const CANAUX: Record<string, { fr: string; ar: string }> = {
  email: { fr: "E-mail", ar: "البريد الإلكتروني" }, whatsapp: { fr: "WhatsApp", ar: "واتساب" },
  telephone: { fr: "Téléphone", ar: "الهاتف" }, agence: { fr: "Dépôt en agence", ar: "إيداع بالوكالة" },
  courrier: { fr: "Courrier recommandé", ar: "رسالة مضمونة" }, portail: { fr: "Portail assureur", ar: "بوابة شركة التأمين" },
};
const RESPONSIBILITY: Record<string, { fr: string; ar: string }> = {
  responsable: { fr: "Responsable", ar: "مسؤول" }, non_responsable: { fr: "Non responsable", ar: "غير مسؤول" },
  partagee: { fr: "Partagée", ar: "مشتركة" }, a_determiner: { fr: "À déterminer", ar: "قيد التحديد" },
};

type Item = any;
type Option = { id: string; plate?: string; brand?: string; model?: string; nom?: string; nomAr?: string | null };

export function SinistresView({initialId}:{initialId?:string}={}) {
  const { lang, dir } = useI18n();
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const [items, setItems] = useState<Item[]>([]);
  const [options, setOptions] = useState<{ vehicles: Option[]; assureurs: Option[] }>({ vehicles: [], assureurs: [] });
  const [filters, setFilters] = useState({ q: "", statut: "all", vehicleId: "all", assureurId: "all", du: "", au: "" });
  const [order, setOrder] = useState("default");
  const orderedItems = order === "default" ? items : [...items].sort((a, b) => order === "amount" ? b.montantEstime - a.montantEstime : Date.parse(a.dateHeure) - Date.parse(b.dateHeure));
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  useNavigationReady(!loading);
  const [selected, setSelected] = useState<Item | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  // L'assistant de déclaration (phase 2) s'ouvre depuis la carte comme
  // depuis le détail : on garde donc le sinistre ciblé à part.
  const [wizard, setWizard] = useState<Item | null>(null);
  // Phase 3 — le constat amiable s'ouvre depuis le détail du dossier.
  const [constat, setConstat] = useState<Item | null>(null);
  const [agence, setAgence] = useState<{ nom?: string; ville?: string; telephone?: string; email?: string } | null>(null);
  // Création d'un dossier : le bouton n'apparaît que pour les rôles qui
  // ont le droit d'écriture (même règle que la route POST côté serveur).
  const [showCreate, setShowCreate] = useState(false);
  // Restitution du focus (a11y) : le dialogue est démonté à la fermeture
  // (`showCreate && <Dialog>`), Radix ne peut donc pas restituer le focus
  // tout seul — on mémorise le déclencheur à l'ouverture et on y revient.
  const createTriggerRef = useRef<HTMLElement | null>(null);
  const openCreate = () => { createTriggerRef.current = document.activeElement as HTMLElement | null; setShowCreate(true); };
  const closeCreate = () => { setShowCreate(false); requestAnimationFrame(() => createTriggerRef.current?.focus()); };
  const [role, setRole] = useState("");

  const latestRequest = useRef(0);
  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    setLoadError(false);
    const p = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => v && v !== "all" && p.set(k, v));
    try {
      const r = await fetch(`/api/sinistres?${p}`);
      if (!r.ok) throw new Error("Sinistres indisponibles");
      const data = await r.json();
      if (request === latestRequest.current) setItems(data);
    } catch {
      if (request !== latestRequest.current) return;
      setLoadError(true);
    } finally { if (request === latestRequest.current) setLoading(false); }
  }, [filters]);
  useEffect(()=>{
    if(!initialId)return;
    const controller=new AbortController();
    fetch("/api/sinistres/"+encodeURIComponent(initialId),{signal:controller.signal})
      .then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>setSelected(data))
      .catch(()=>{if(!controller.signal.aborted)setLoadError(true)});
    return ()=>controller.abort();
  },[initialId]);
  const firstLoad = useRef(true);
  useEffect(() => {
    if (firstLoad.current) { firstLoad.current = false; load(); return; }
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);
  useEffect(() => { fetch("/api/sinistres/options").then(r => r.ok ? r.json() : null).then(d => { if (!d) return; setOptions(d); setAgence(d.agence ?? null); }); }, []);
  useEffect(() => { fetch("/api/auth/me", { credentials: "include" }).then(r => r.ok ? r.json() : null).then(d => { if (d?.user) setRole(d.user.role); }).catch(() => {}); }, []);

  // L'assistant a besoin du dossier COMPLET (parties, brouillon JSONB) :
  // la liste n'en renvoie qu'un extrait.
  async function openWizard(id: string) {
    setDetailLoading(true);
    try { const r = await fetch(`/api/sinistres/${id}`); if (r.ok) setWizard(await r.json()); }
    finally { setDetailLoading(false); }
  }

  async function openDetail(id: string) {
    setDetailLoading(true);
    const r = await fetch(`/api/sinistres/${id}`);
    if (r.ok) setSelected(await r.json());
    setDetailLoading(false);
  }
  const date = (v: string) => new Intl.DateTimeFormat(ar ? "ar-MA" : "fr-MA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));
  const canCreate = canModify(role, "sinistres");
  const filtresActifs = Boolean(filters.q) || filters.statut !== "all" || filters.vehicleId !== "all" || filters.assureurId !== "all" || Boolean(filters.du) || Boolean(filters.au);

  const activeFilters: { key: keyof typeof filters; label: string; empty: string }[] = [
    ...(filters.q ? [{ key: "q" as const, label: `${tx("Recherche", "البحث")} : ${filters.q}`, empty: "" }] : []),
    ...(filters.statut !== "all" ? [{ key: "statut" as const, label: STATUS[filters.statut]?.[lang] || filters.statut, empty: "all" }] : []),
    ...(filters.vehicleId !== "all" ? [{ key: "vehicleId" as const, label: options.vehicles.find(v => v.id === filters.vehicleId)?.plate || filters.vehicleId, empty: "all" }] : []),
    ...(filters.assureurId !== "all" ? [{ key: "assureurId" as const, label: options.assureurs.map(v => ({ id: v.id, label: (ar && v.nomAr) || v.nom || "" })).find(v => v.id === filters.assureurId)?.label || filters.assureurId, empty: "all" }] : []),
    ...(filters.du ? [{ key: "du" as const, label: `${tx("Du", "من")} : ${displayFilterDate(filters.du)}`, empty: "" }] : []),
    ...(filters.au ? [{ key: "au" as const, label: `${tx("Au", "إلى")} : ${displayFilterDate(filters.au)}`, empty: "" }] : []),
  ];
  const resetFilters = () => setFilters({ q: "", statut: "all", vehicleId: "all", assureurId: "all", du: "", au: "" });
  const mobileHeaderActions = canCreate ? (
    <Button type="button" variant="brand" data-compact="true" className="mt-3 h-11 gap-2 rounded-full px-5 font-semibold" onClick={openCreate}>
      <AppIcon name="add" size="sm" /> {tx("Nouveau sinistre", "حادث جديد")}
    </Button>
  ) : undefined;

  const headerTitle = tx("Sinistres", "الحوادث");
  const headerSubtitle = tx("Déclarations, suivi assureur et indemnisation — Loi 17-99", "التصريحات وتتبع التأمين والتعويض — القانون 17-99");
  const headerActions = canCreate ? <Button variant="brand" className="w-full sm:w-auto" onClick={openCreate}>
    <AppIcon name="add" size="sm"/> {tx("Nouveau sinistre", "حادث جديد")}
  </Button> : undefined;

  return <PageShell
    dir={dir}
    className="max-lg:pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
    header={<>
      <div className="contents lg:hidden">
        <AppHeader variant="page" title={headerTitle} subtitle={tx(`${items.length} sinistres · Loi 17-99`, `${items.length} حوادث · القانون 17-99`)} actions={mobileHeaderActions} className="max-lg:mt-1" />
      </div>
      <div className="hidden lg:contents">
        <PageHeaderBanner title={headerTitle} subtitle={headerSubtitle} actions={headerActions} />
      </div>
    </>}
  >

    <RegisterOverview title={tx("Synthèse des sinistres", "ملخص الحوادث")} description={tx("Dossiers affichés selon les filtres sélectionnés.", "الملفات المعروضة حسب عوامل التصفية المختارة.")}>
      <div className="workspace-stats">
        {[
          { label: tx("Dossiers affichés", "الملفات المعروضة"), value: items.length, icon: "claims" as const },
          { label: tx("Brouillons", "مسودات"), value: items.filter(s => s.statut === "brouillon").length, icon: "document" as const },
          { label: tx("Expertise ou réparation", "خبرة أو إصلاح"), value: items.filter(s => ["expertise", "reparation"].includes(s.statut)).length, icon: "maintenance" as const },
          { label: tx("Indemnisés", "تم التعويض"), value: items.filter(s => s.statut === "indemnise").length, icon: "payment" as const },
          { label: tx("Clôturés", "مغلقة"), value: items.filter(s => s.statut === "cloture").length, icon: "checklist-done" as const },
        ].map(stat => <div key={stat.label}><span className="workspace-stat-icon"><AppIcon name={stat.icon} size="lg" /></span><span>{stat.label}</span><strong>{loading || loadError ? "—" : stat.value}</strong></div>)}
      </div>
    </RegisterOverview>

    <div className="space-y-2 px-1 lg:hidden">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <AppIcon name="search" size="sm" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ck-subtle" />
          <Input
            value={filters.q}
            onChange={e => setFilters(f => ({ ...f, q: e.target.value }))}
            placeholder={tx("Référence, plaque, conducteur, ville…", "المرجع، اللوحة، السائق، المدينة…")}
            aria-label={tx("Rechercher un sinistre", "البحث عن حادث")}
            className="h-11 !min-h-11 rounded-xl border border-line bg-surface-card ps-9 text-ink shadow-none placeholder:text-ck-subtle hover:bg-surface-card-hover"
          />
        </div>
        <FilterSheet
          open={filterSheetOpen}
          onOpenChange={setFilterSheetOpen}
          title={tx("Filtres", "الفلاتر")}
          dir={dir}
          onReset={resetFilters}
          resetLabel={tx("Réinitialiser", "إعادة التعيين")}
          applyLabel={tx("Appliquer", "تطبيق")}
          closeLabel={tx("Fermer", "إغلاق")}
          trigger={
            <Button type="button" variant="outline" size="icon" aria-label={tx("Filtres", "الفلاتر")} className="mobile-filter-control relative size-11 shrink-0 rounded-xl border border-line bg-surface-card text-ink shadow-none hover:bg-surface-card-hover sm:size-11">
              <AppIcon name="filter" size="sm" />
              {filtresActifs && <span aria-hidden="true" data-active-filter-dot className="absolute end-2 top-2 size-1.5 rounded-full bg-ink" />}
            </Button>
          }
        >
          <div className="space-y-1.5">
            <label htmlFor="sinistres-statut" className="block text-xs font-semibold text-ck-muted">{tx("Statut", "الحالة")}</label>
            <Filter id="sinistres-statut" className="h-11 w-full rounded-xl border border-line bg-surface-card text-ink !h-11" value={filters.statut} onChange={v => setFilters(f => ({ ...f, statut: v }))} placeholder={tx("Statut", "الحالة")} all={tx("Tous les statuts", "كل الحالات")} options={STATUSES.map(id => ({ id, label: STATUS[id][lang] }))} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sinistres-vehicle" className="block text-xs font-semibold text-ck-muted">{tx("Véhicule", "المركبة")}</label>
            <Filter id="sinistres-vehicle" className="h-11 w-full rounded-xl border border-line bg-surface-card text-ink !h-11" value={filters.vehicleId} onChange={v => setFilters(f => ({ ...f, vehicleId: v }))} placeholder={tx("Véhicule", "المركبة")} all={tx("Tous les véhicules", "كل المركبات")} options={options.vehicles.map(v => ({ id: v.id, label: `${v.plate} · ${v.brand} ${v.model}` }))} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="sinistres-assureur" className="block text-xs font-semibold text-ck-muted">{tx("Assureur", "شركة التأمين")}</label>
            <Filter id="sinistres-assureur" className="h-11 w-full rounded-xl border border-line bg-surface-card text-ink !h-11" value={filters.assureurId} onChange={v => setFilters(f => ({ ...f, assureurId: v }))} placeholder={tx("Assureur", "شركة التأمين")} all={tx("Tous les assureurs", "كل شركات التأمين")} options={options.assureurs.map(v => ({ id: v.id, label: (ar && v.nomAr) || v.nom || "" }))} />
          </div>
          <fieldset className="min-w-0">
            <legend className="mb-2 text-xs font-semibold text-ck-muted">{tx("Période", "الفترة")}</legend>
            <div className="grid grid-cols-2 gap-3">
              <FilterDate id="sinistres-du" label={tx("Du", "من")} value={filters.du} onChange={value => setFilters(f => ({ ...f, du: value }))} />
              <FilterDate id="sinistres-au" label={tx("Au", "إلى")} value={filters.au} onChange={value => setFilters(f => ({ ...f, au: value }))} />
            </div>
          </fieldset>
        </FilterSheet>
      </div>
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label={tx("Filtres actifs", "الفلاتر النشطة")}>
          {activeFilters.map(filter => (
            <button key={filter.key} type="button" onClick={() => setFilters(f => ({ ...f, [filter.key]: filter.empty }))} aria-label={`${tx("Supprimer le filtre", "حذف الفلتر")} ${filter.label}`} className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border border-line bg-surface-card px-2.5 py-1 text-xs font-medium text-ck-muted tabular-nums focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:outline-none">
              <span className="truncate">{filter.label}</span><AppIcon name="close" size="sm" />
            </button>
          ))}
        </div>
      )}
    </div>

    <Card className="dispatch-register-filters hidden p-3 lg:block"><div className="grid grid-cols-2 gap-2 lg:grid-cols-6 xl:grid-cols-12">
      <div className="relative col-span-2 lg:col-span-6 xl:col-span-4"><AppIcon name="search" tone="neutral" size="sm" className="absolute start-3 top-1/2 -translate-y-1/2"/><Input aria-label={tx("Rechercher un sinistre", "البحث عن حادث")} className="ps-9" value={filters.q} onChange={e => setFilters(f => ({...f, q:e.target.value}))} placeholder={tx("Référence, plaque, conducteur, ville…", "المرجع، اللوحة، السائق، المدينة…")}/></div>
      <Filter className="w-full min-w-0 lg:col-span-2" ariaLabel={tx("Statut", "الحالة")} value={filters.statut} onChange={v => setFilters(f => ({...f, statut:v}))} placeholder={tx("Statut", "الحالة")} all={tx("Tous les statuts", "كل الحالات")} options={STATUSES.map(id => ({ id, label: STATUS[id][lang] }))}/>
      <Filter className="w-full min-w-0 lg:col-span-2 xl:col-span-3" ariaLabel={tx("Véhicule", "المركبة")} value={filters.vehicleId} onChange={v => setFilters(f => ({...f, vehicleId:v}))} placeholder={tx("Véhicule", "المركبة")} all={tx("Tous les véhicules", "كل المركبات")} options={options.vehicles.map(v => ({ id:v.id, label:`${v.plate} · ${v.brand} ${v.model}` }))}/>
      <Filter className="w-full min-w-0 lg:col-span-2 xl:col-span-3" ariaLabel={tx("Assureur", "شركة التأمين")} value={filters.assureurId} onChange={v => setFilters(f => ({...f, assureurId:v}))} placeholder={tx("Assureur", "شركة التأمين")} all={tx("Tous les assureurs", "كل شركات التأمين")} options={options.assureurs.map(v => ({ id:v.id, label:(ar && v.nomAr) || v.nom || "" }))}/>
      <div className="col-span-2 grid min-w-0 grid-cols-2 gap-2 lg:col-span-6"><Input aria-label={tx("Du", "من")} type="date" value={filters.du} onChange={e => setFilters(f => ({...f, du:e.target.value}))}/><Input aria-label={tx("Au", "إلى")} type="date" value={filters.au} onChange={e => setFilters(f => ({...f, au:e.target.value}))}/></div>
    </div></Card>

    {!loading && !loadError && items.length > 0 && <div className="studio-exposure">
      <span>{tx("Estimation des dossiers affichés", "تقدير الملفات المعروضة")}</span>
      <b dir="ltr">{formatMAD(items.reduce((total, claim) => total + Number(claim.montantEstime || 0), 0))}</b>
    </div>}
    {!loading && !loadError && items.length > 1 && <label className="studio-order">{tx("Ordre des dossiers", "ترتيب الملفات")}
      <select value={order} onChange={e => setOrder(e.target.value)}>
        <option value="default">{tx("Ordre du registre", "ترتيب السجل")}</option>
        <option value="oldest">{tx("Sinistres les plus anciens", "أقدم الحوادث")}</option>
        <option value="amount">{tx("Estimation décroissante", "أعلى تقدير")}</option>
      </select></label>}
    {!loading && !loadError && <SectionResults
      label={tx(`${items.length} dossier${items.length === 1 ? "" : "s"}`, `${items.length} ملف`)}
      onReset={filtresActifs ? resetFilters : undefined} resetLabel={tx("Réinitialiser les filtres", "إعادة ضبط الفلاتر")} />}
    {loading ? <div className="space-y-3" role="status" aria-busy="true" aria-label={tx("Chargement des sinistres", "جارٍ تحميل الحوادث")}>{[1,2,3].map(i => <Skeleton key={i} className="h-28 rounded-card" />)}</div> : loadError ?
      <SectionLoadError title={tx("Sinistres indisponibles", "ملفات الحوادث غير متاحة")} retryLabel={tx("Réessayer", "إعادة المحاولة")} onRetry={load} /> : items.length === 0 ?
      <EmptyState icon="claims" title={tx("Aucun sinistre trouvé", "لم يتم العثور على أي حادث")} description={filtresActifs ? tx("Aucun dossier ne correspond aux filtres choisis.", "لا ملفات مطابقة للفلاتر.") : tx("Les dossiers déclarés apparaîtront ici.", "ستظهر الملفات المصرح بها هنا.")} action={canCreate && !filtresActifs ? <Button variant="outline" className="gap-2" onClick={openCreate}><AppIcon name="add" size="sm"/> {tx("Créer le premier dossier", "إنشاء أول ملف")}</Button> : undefined} /> :
      <>
        <div className="space-y-3 px-1 lg:hidden">
          {orderedItems.map(s => <SinistreMobileCard key={s.id} claim={s} lang={lang} detailLoading={detailLoading} onOpen={() => openDetail(s.id)} />)}
        </div>
        <div className="hidden space-y-3 lg:block">{orderedItems.map(s => <Card key={s.id} className="register-result relative transition-colors hover:bg-surface-hover active:bg-surface-subtle"><CardContent className="flex items-center gap-3 p-3">
        <button type="button" onClick={() => openDetail(s.id)} aria-label={`${tx("Ouvrir le sinistre", "فتح ملف الحادث")} \u2068${s.reference}\u2069 — \u2068${s.vehicle.brand} ${s.vehicle.model}\u2069 — \u2068${formatMAD(s.montantEstime)}\u2069`} className="absolute inset-0 z-[1] rounded-card focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand" />
        <IconTile name="claims" tone={s.blesses ? "danger" : "neutral"}/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="h-data-1"><bdi dir="ltr">{s.reference}</bdi></span><StatusBadge tone={(STATUS[s.statut]?.cls ?? "tone-neutral").replace("tone-", "") as StatusTone} label={STATUS[s.statut]?.[lang]} />{/* Compte à rebours de déclaration — phase 2 */}<SinistreDeadlineChip dateHeure={s.dateHeure} type={s.type} dateDeclaration={s.dateDeclaration} lang={lang}/>{s.blesses && <StatusBadge tone="danger" label={tx("Blessé(s)", "إصابات")} />}</div><p className="mt-1 flex flex-wrap items-center gap-2 text-ink"><span className="h-data-2">{s.vehicle.brand} {s.vehicle.model}</span><PlateBadge plate={s.vehicle.plate} compact /><span className="h-meta">· {TYPES[s.type]?.[lang]} · {s.ville}</span></p><p className="h-meta mt-1">{date(s.dateHeure)}{s.assureur ? ` · ${(ar && s.assureur.nomAr) || s.assureur.nom}` : ""}</p></div><div className="hidden text-end sm:block"><p className="h-eyebrow">{tx("Estimation", "التقدير")}</p><p className="h-amount-sm mt-1">{formatMAD(s.montantEstime)}</p></div>
        <Button variant="outline" size="sm" className="relative z-[2] hidden shrink-0 lg:inline-flex" onClick={() => openWizard(s.id)}><AppIcon name="document-add" size="sm" className="me-1.5"/>{s.dateDeclaration ? tx("Déclaration", "التصريح") : tx("Déclarer", "تصريح")}</Button>
        <AppIcon name={detailLoading ? "loading" : "chevron-right"} size="sm" className={cn(detailLoading && "animate-spin")}/>
      </CardContent></Card>)}</div>
      </>}

    {showCreate && <SinistreCreateDialog open lang={lang} vehicles={options.vehicles} assureurs={options.assureurs} onClose={closeCreate} onCreated={created => { setShowCreate(false); load(); if (created?.id) openDetail(created.id); }} />}
    {selected && <ClaimDetail canDelete={role === "admin"} claim={selected} ar={ar} close={() => setSelected(null)} onDeclare={() => { setWizard(selected); setSelected(null); }} onConstat={() => { setConstat(selected); setSelected(null); }} onDocsChange={load} />}
    {constat && <SinistreConstatDialog open claim={constat} lang={lang} onClose={() => setConstat(null)} onSaved={load} />}
    {wizard && <SinistreDeclarationWizard open claim={wizard} lang={lang} agence={agence} onClose={() => setWizard(null)} onSaved={updated => { if (updated) setWizard((w: Item) => w ? { ...w, ...updated } : w); load(); }} />}
  </PageShell>;
}

/** Format d'affichage seulement : la valeur YYYY-MM-DD du filtre reste intacte. */
function displayFilterDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function FilterDate({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    const input = inputRef.current;
    if (!input) return;
    try {
      if (typeof input.showPicker === "function") {
        input.showPicker();
        return;
      }
    } catch {
      // Safari / WebView : le champ reste focalisable pour le sélecteur natif.
    }
    input.focus({ preventScroll: true });
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-ck-muted">{label}</label>
      <div className="relative">
        <button id={id} type="button" aria-describedby={`${id}-display`} onClick={openPicker} className="mobile-filter-control flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface-card px-3 text-sm text-ink tabular-nums focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:outline-none">
          <span id={`${id}-display`} dir="auto">{value ? <bdi dir="ltr">{displayFilterDate(value)}</bdi> : <DateSuggestionText />}</span>
          <AppIcon name="calendar" size="sm" className="text-ck-subtle" />
        </button>
        <input ref={inputRef} type="date" lang="fr" tabIndex={-1} aria-hidden="true" value={value} onChange={e => onChange(e.target.value)} className="pointer-events-none absolute bottom-0 start-0 h-px w-px opacity-0" />
      </div>
    </div>
  );
}

function SinistreMobileCard({ claim: s, lang, detailLoading, onOpen }: { claim: Item; lang: "fr" | "ar"; detailLoading: boolean; onOpen: () => void }) {
  const ar = lang === "ar";
  const deadline = evaluerDelaiSinistre({ dateHeure: s.dateHeure, type: s.type, dateDeclaration: s.dateDeclaration, lang });
  // Seuils VISUELS uniquement : ni le calcul légal ni les libellés ne changent.
  const red = !deadline.declare && deadline.joursRestants !== null && deadline.joursRestants <= 1;
  const amber = !deadline.declare && !red && deadline.joursRestants !== null && deadline.joursRestants <= 3;
  const insurer = (ar && s.assureur?.nomAr) || s.assureur?.nom;
  const dateLabel = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(s.dateHeure));

  return (
    <button
      type="button"
      data-sinistre-card
      onClick={onOpen}
      className={cn(
        "block w-full rounded-card border border-line bg-surface-card p-4 text-start font-sans text-ink tabular-nums shadow-none focus-visible:ring-2 focus-visible:ring-brand-text focus-visible:ring-offset-2 focus-visible:outline-none",
        red && "border-s-[3px] border-s-danger",
        amber && "border-s-[3px] border-s-warning",
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-sm font-semibold text-ink">{s.reference}</span>
        <StatusBadge tone={(STATUS[s.statut]?.cls ?? "tone-neutral").replace("tone-", "") as StatusTone} label={STATUS[s.statut]?.[lang]} className="max-w-[55%] justify-center text-center whitespace-normal" />
      </span>
      <span className="mt-2 flex items-center justify-between gap-2">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{s.vehicle.brand} {s.vehicle.model}</span>
          <PlateBadge plate={s.vehicle.plate} compact />
        </span>
        <AppIcon name={detailLoading ? "loading" : "chevron-right"} size="sm" className={cn("text-ck-subtle", detailLoading && "animate-spin")} />
      </span>
      <span className="mt-2 block text-sm text-ck-muted">{[TYPES[s.type]?.[lang], s.ville].filter(Boolean).join(" · ")}</span>
      {(deadline.declare || insurer || s.blesses) && (
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ck-muted">
          {(deadline.declare || insurer) && <span>{ar ? "شركة التأمين" : "Assureur"} : {[deadline.declare ? deadline.label[lang] : null, insurer].filter(Boolean).join(" · ")}</span>}
          {s.blesses && <span className="text-danger">{ar ? "إصابات" : "Blessé(s)"}</span>}
        </span>
      )}
      <span className="mt-3 flex items-start justify-between gap-2">
        <time dateTime={s.dateHeure} className="shrink-0 pt-1 text-xs text-ck-subtle" dir="ltr">{dateLabel}</time>
        {!deadline.declare && (
          <span
            title={`${ar ? "آخر أجل" : "Échéance"} : ${new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(deadline.dateLimite)}`}
            className={cn(
              "inline-flex min-w-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold leading-4",
              red ? "bg-danger-soft text-danger" : amber ? "bg-warning-soft text-warning" : "text-success",
            )}
          >
            <AppIcon name="clock" size="sm" />
            <span>{deadline.label[lang]}</span>
          </span>
        )}
      </span>
    </button>
  );
}

function Filter({value,onChange,placeholder,all,options,className,id,ariaLabel}:{value:string;onChange:(v:string)=>void;placeholder:string;all:string;options:{id:string;label:string}[];className?:string;id?:string;ariaLabel?:string}) {
  return <Select value={value} onValueChange={onChange}><SelectTrigger id={id} aria-label={ariaLabel} className={className}><SelectValue placeholder={placeholder}/></SelectTrigger><SelectContent><SelectItem value="all">{all}</SelectItem>{options.map(o => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent></Select>;
}

function ClaimDetail({claim,ar,close,onDeclare,onConstat,onDocsChange,canDelete}:{claim:any;canDelete:boolean;ar:boolean;close:()=>void;onDeclare:()=>void;onConstat:()=>void;onDocsChange:()=>void}) {
  const [s, setClaim] = useState(claim);
  const [finPrevue, setFinPrevue] = useState(claim.immobilisationFinPrevue?.slice(0, 10) ?? "");
  const [savingImmobilisation, setSavingImmobilisation] = useState(false);
  const [immobilisationError, setImmobilisationError] = useState("");
  const tx=(fr:string,a:string)=>ar?a:fr; const lang=ar?"ar":"fr";
  // Une date absente dans une source partielle reste inconnue, sans la remplacer par la date du sinistre.
  const date=(v:string | null | undefined)=>{
    const parsed = v ? new Date(v) : null;
    return parsed && Number.isFinite(parsed.getTime())
      ? new Intl.DateTimeFormat(ar?"ar-MA-u-nu-latn":"fr-MA",{dateStyle:"medium",timeStyle:"short"}).format(parsed)
      : "—";
  };
  const dateOnly=(v:string)=>new Intl.DateTimeFormat(ar?"ar-MA":"fr-FR",{day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(v));
  const history = s.historique?.length ? s.historique : [{id:"created",action:tx("Dossier créé","تم إنشاء الملف"),statut:s.statut,createdAt:s.createdAt}];
  const immobilise = Boolean(s.immobilisationDebut && !s.immobilisationFinReelle);
  async function updateImmobilisation(action: "immobiliser" | "liberer") {
    setSavingImmobilisation(true);
    setImmobilisationError("");
    try {
      const response = await fetch(`/api/sinistres/${s.id}/immobilisation`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, finPrevue: finPrevue || null }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        setImmobilisationError(localizeApiError(error.error, lang) || tx("Mise à jour impossible.", "تعذر التحديث."));
        return;
      }
      const detail = await fetch(`/api/sinistres/${s.id}`);
      if (detail.ok) setClaim(await detail.json());
      onDocsChange();
    } finally {
      setSavingImmobilisation(false);
    }
  }
  return <Dialog open onOpenChange={o=>!o&&close()}><DialogContent className="max-h-[90vh] w-[95vw] max-w-3xl overflow-y-auto" dir={ar?"rtl":"ltr"}><DialogHeader><DialogTitle className="flex items-center gap-2"><AppIcon name="claims" tone="neutral"/> {s.reference}</DialogTitle><DialogDescription>{TYPES[s.type]?.[lang]} · {s.ville} · {date(s.dateHeure)}</DialogDescription></DialogHeader>
    <DetailOverview items={[
      { label: tx("Statut", "الحالة"), value: STATUS[s.statut]?.[lang] || "—" },
      { label: tx("Véhicule", "المركبة"), value: `${s.vehicle.brand} ${s.vehicle.model}` },
      { label: tx("Date", "التاريخ"), value: date(s.dateHeure) },
      { label: tx("Montant estimé", "المبلغ المقدر"), value: s.montantEstime != null ? formatMAD(s.montantEstime) : "—" },
    ]} />
    {/* Phase 2 — l'échéance assureur ouvre le détail : c'est l'information
        la plus périssable du dossier. */}
    <SinistreDeadlineBanner dateHeure={s.dateHeure} type={s.type} dateDeclaration={s.dateDeclaration} lang={lang as "fr"|"ar"}/>
    <div className="flex flex-wrap gap-2">
      <Button onClick={onDeclare}><AppIcon name="document-add" size="sm" className="me-1.5"/>{s.dateDeclaration ? tx("Rouvrir la déclaration","فتح التصريح") : tx("Déclarer à l'assureur","التصريح لدى شركة التأمين")}</Button>
      <Button asChild variant="outline"><a href={`/api/sinistres/${s.id}/declaration/pdf?lang=fr&download=1`} target="_blank" rel="noopener noreferrer"><AppIcon name="download" size="sm" className="me-1.5"/>{tx("PDF français", "PDF بالفرنسية")}</a></Button>
      <Button asChild variant="outline"><a href={`/api/sinistres/${s.id}/declaration/pdf?lang=ar&download=1`} target="_blank" rel="noopener noreferrer"><AppIcon name="download" size="sm" className="me-1.5"/>{tx("PDF العربية", "PDF بالعربية")}</a></Button>
      {/* Phase 3 — constat amiable numérique, exportable en PDF bilingue. */}
      <Button variant="outline" onClick={onConstat}><AppIcon name="document-signed" size="sm" className="me-1.5"/>{s.constatSigneLe ? tx("Constat amiable (signé)","المحضر الودي (موقع)") : tx("Constat amiable","المحضر الودي")}</Button>
    </div>
    <div className="grid gap-3 md:grid-cols-2"><Section title={tx("Dossier","الملف")}><Line label={tx("Statut","الحالة")} value={STATUS[s.statut]?.[lang]}/><Line label={tx("Véhicule","المركبة")} value={<>{s.vehicle.brand} {s.vehicle.model} · <PlateBadge plate={s.vehicle.plate} compact /></>}/><Line label={tx("Réservation","الحجز")} value={s.reservation?.reference}/><Line label={tx("Client / conducteur","العميل / السائق")} value={s.client?`${s.client.firstName} ${s.client.lastName}`:s.conducteurNom}/><Line label={tx("Responsabilité","المسؤولية")} value={RESPONSIBILITY[s.responsabilite]?.[lang]}/><Line label={tx("Déclaré le","تاريخ التصريح")} value={s.dateDeclaration?date(s.dateDeclaration):tx("Non déclaré","لم يتم التصريح")}/><Line label={tx("Canal","القناة")} value={s.canalDeclaration?CANAUX[s.canalDeclaration]?.[lang]:null}/><Line label={tx("Accusé de réception","وصل التوصل")} value={s.accuseReception}/></Section>
    <Section title={tx("Constat et autorités","المعاينة والسلطات")}><Line label={tx("Lieu","المكان")} value={[s.ville,s.adresse].filter(Boolean).join(" · ")}/><Line label={tx("Blessés","الإصابات")} value={s.blesses?tx("Oui","نعم"):tx("Non","لا")}/><Line label={tx("PV","المحضر")} value={s.pvPolice?`${s.pvAutorite||""} · ${s.pvNumero||""}`:tx("Non","لا")}/><Line label={tx("Constat amiable","المعاينة الودية")} value={s.constatAmiable?tx("Oui","نعم"):tx("Non","لا")}/></Section>
    <Section title={tx("Assurance et montants","التأمين والمبالغ")}><Line label={tx("Assureur","شركة التأمين")} value={(ar&&s.assureur?.nomAr)||s.assureur?.nom}/><Line label={tx("Police","رقم الوثيقة")} value={s.numeroPolice}/><Line label={tx("Dossier assureur","ملف شركة التأمين")} value={s.numeroDossierAssureur}/><Line label={tx("Franchise","التحمل")} value={formatMAD(s.franchise)}/><Line label={tx("Estimé / indemnisé","المقدر / المعوض")} value={`${formatMAD(s.montantEstime)} / ${formatMAD(s.montantIndemnise)}`}/><Line label={tx("Charge client","على عاتق العميل")} value={formatMAD(s.montantChargeClient)}/></Section>
    <Section title={tx("Tiers et description","الأطراف والوصف")}><Line label={tx("Tiers impliqués","الأطراف المعنية")} value={String(s.parties?.length||0)}/><Line label={tx("Constat amiable signé","المحضر الودي موقع")} value={s.constatSigneLe?date(s.constatSigneLe):tx("Non","لا")}/>{s.description&&<p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.description}</p>}</Section></div>

    {/* Phase 4.1 — blocage calendrier et réservations impactées. */}
    <Section title={tx("Immobilisation et réservations","توقف المركبة والحجوزات")}>
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="min-w-0 flex-1 text-sm">
            <span className="h-meta mb-1 block">{tx("Fin prévue (optionnelle)","النهاية المتوقعة (اختيارية)")}</span>
            <Input type="date" value={finPrevue} disabled={savingImmobilisation} onChange={e=>setFinPrevue(e.target.value)} />
          </label>
          {immobilise ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={savingImmobilisation} onClick={()=>updateImmobilisation("immobiliser")}>
                <AppIcon name="edit" size="sm" className="me-1.5"/>{tx("Mettre à jour","تحديث")}
              </Button>
              <Button variant="outline" disabled={savingImmobilisation} onClick={()=>updateImmobilisation("liberer")}>
                <AppIcon name={savingImmobilisation?"loading":"success"} size="sm" className={cn("me-1.5",savingImmobilisation&&"animate-spin")}/>
                {tx("Remettre en circulation","إعادة المركبة للخدمة")}
              </Button>
            </div>
          ) : (
            <Button disabled={savingImmobilisation} onClick={()=>updateImmobilisation("immobiliser")}>
              <AppIcon name={savingImmobilisation?"loading":"warning"} size="sm" className={cn("me-1.5",savingImmobilisation&&"animate-spin")}/>
              {tx("Immobiliser le véhicule","توقيف المركبة")}
            </Button>
          )}
        </div>
        {immobilisationError && <p className="text-sm font-medium text-destructive">{immobilisationError}</p>}
        {immobilise && <div className="rounded-lg bg-destructive/5 p-3">
          <p className="text-sm font-semibold text-destructive">{tx("Véhicule immobilisé et bloqué dans le calendrier","المركبة متوقفة ومحجوزة في التقويم")}</p>
          <p className="h-meta mt-1 tabular-nums">{dateOnly(s.immobilisationDebut)} → {s.immobilisationFinPrevue?dateOnly(s.immobilisationFinPrevue):tx("durée indéterminée","مدة غير محددة")}</p>
        </div>}
        {(s.reservationsImpactees?.length ?? 0) > 0 && <div>
          <p className="text-sm font-semibold text-ink">{tx("Réservations à réaffecter","حجوزات يجب إعادة تخصيصها")} ({s.reservationsImpactees.length})</p>
          <div className="mt-2 space-y-2">{s.reservationsImpactees.map((r:any)=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-2.5 text-sm bg-surface-card"><span className="font-semibold">{r.reference} · {r.client.companyName||`${r.client.firstName} ${r.client.lastName}`}</span><span className="h-meta tabular-nums">{dateOnly(r.startDate)} → {dateOnly(r.endDate)}</span></div>)}</div>
        </div>}
      </div>
    </Section>

    {/* Phase 3 — pièces réellement téléversées + indicateur « dossier complet ». */}
    <Section title={tx("Pièces du dossier","وثائق الملف")}><SinistreDocumentsSection sinistreId={s.id} lang={lang as "fr"|"ar"} onChange={onDocsChange}/></Section>
    {canDelete && s.statut === "brouillon" && !s.dateDeclaration && !s.constatSigneLe && !s.immobilisationDebut && <DeleteDraftButton
      endpoint={`/api/sinistres/${s.id}`} onDeleted={() => { close(); onDocsChange(); }} />}
    <Section title={tx("Chronologie","التسلسل الزمني")}><div className="space-y-0">{history.map((h:any)=><div key={h.id} className="relative flex gap-3 pb-5 last:pb-0"><div className="relative z-10 mt-1 h-3 w-3 shrink-0 rounded-full bg-ink"/><div className="-ms-[19px] mt-3 w-px bg-surface-card-hover"/><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-ink">{h.action}</p>{h.commentaire&&<p className="h-meta mt-1">{h.commentaire}</p>}<p className="h-ref mt-1">{date(h.createdAt)}</p></div></div>)}</div></Section>
  </DialogContent></Dialog>;
}
function Section({title,children}:{title:string;children:React.ReactNode}) { return <div className="rounded-lg bg-surface-card p-3"><h3 className="h-eyebrow mb-3 text-ink">{title}</h3>{children}</div>; }
function Line({label,value}:{label:string;value?:React.ReactNode}) { return <div className="flex justify-between gap-3 py-1.5"><span className="h-meta">{label}</span><span className="text-end text-sm font-medium tabular-nums">{value||"—"}</span></div>; }
