"use client";

import { clientPortalAddress, resolveClientIdentity, type ClientTasrihProfile } from "@/lib/tasrih/client-profile";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TasrihDocumentsSection } from "@/components/views/tasrih-documents-section";
import { TasrihPortalFields } from "@/components/views/tasrih-portal-fields";
import { useI18n } from "@/lib/i18n";
import { portalPlate } from "@/lib/tasrih/vehicles";
import { toMoroccanNationalPhone } from "@/lib/phone";

type Infraction = {
  id: string; reference: string; driverClientId?: string | null; reservationId?: string | null; hasSignedContract?: boolean;
  vehicle?: { plate: string; brand: string; model: string; plateNumber?: string | null; plateLetterAr?: string | null; plateWilaya?: string | null } | null;
  driverClient?: (ClientTasrihProfile & { id: string; type?: string; firstName: string; lastName: string; companyName?: string | null; cin?: string | null; passportNumber?: string | null; licenseNumber?: string | null; licenseCountry?: string | null; address?: string | null; city?: string | null; email?: string | null; phone?: string | null }) | null;
};

export function TasrihInfractionView({ portalUrl }: { portalUrl: string }) {
  const { lang } = useI18n();
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => ar ? arabic : fr;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ items: Infraction[]; total: number; pageSize: number } | null>(null);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Infraction | null>(null);
  const [detailError, setDetailError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/infractions?search=${encodeURIComponent(search)}&page=${page}&pageSize=10`, { credentials: "include", signal: controller.signal })
        .then(res => { if (!res.ok) throw new Error(); return res.json(); })
        .then(data => { if (!controller.signal.aborted) { setResult(data); setError(false); } })
        .catch(() => { if (!controller.signal.aborted) setError(true); });
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [search, page]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    fetch(`/api/infractions/${encodeURIComponent(selected)}`, { credentials: "include", signal: controller.signal })
      .then(res => { if (!res.ok) throw new Error(); return res.json(); })
      .then(data => { if (!controller.signal.aborted) { setDetail(data.infraction); setDetailError(false); } })
      .catch(() => { if (!controller.signal.aborted) setDetailError(true); });
    return () => controller.abort();
  }, [selected]);
  const driver = detail?.driverClient;
  return <section className="space-y-3 rounded-xl border border-border bg-surface-card p-4">
    <div><h3 className="font-semibold">{tx("Choisir une infraction", "اختر مخالفة")}</h3><p className="text-sm text-muted-foreground">{tx("Préparez la déclaration à partir d’un dossier existant. Le numéro de l’avis est à saisir depuis le document reçu.", "حضّر التصريح انطلاقًا من ملف موجود. أدخل رقم الإشعار من الوثيقة المستلمة.")}</p></div>
    <Input type="search" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder={tx("Référence, client, plaque", "المرجع الداخلي أو العميل أو اللوحة")} aria-label={tx("Rechercher une infraction", "البحث عن مخالفة")} />
    {error ? <p role="alert">{tx("Impossible de charger les infractions.", "تعذر تحميل المخالفات.")}</p> : !result ? <p role="status">{tx("Chargement…", "جارٍ التحميل…")}</p> : !result.items.length ? <p>{tx("Aucune infraction trouvée.", "لم يتم العثور على مخالفة.")} <a className="underline" href="/?tab=infractions">{tx("Ouvrir les infractions", "فتح المخالفات")}</a></p> : <>
      <ul className="divide-y divide-border">{result.items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div className="text-sm"><p className="font-semibold"><bdi>{item.reference}</bdi> · <bdi>{item.vehicle?.plate || "—"}</bdi></p><p className="text-muted-foreground">{item.driverClient?.companyName || [item.driverClient?.firstName, item.driverClient?.lastName].filter(Boolean).join(" ") || tx("Conducteur à identifier", "يجب تحديد السائق")}</p></div><Button variant="outline" className="min-h-11" aria-label={`${tx("Préparer", "تحضير")} ${item.reference}`} onClick={() => { setDetail(null); setDetailError(false); setSelected(item.id); }}>{tx("Préparer", "تحضير")}</Button></li>)}</ul>
      <div className="flex items-center gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>{tx("Précédent", "السابق")}</Button><span>{page}</span><Button variant="outline" disabled={page * result.pageSize >= result.total} onClick={() => setPage(p => p + 1)}>{tx("Suivant", "التالي")}</Button></div>
    </>}
    <Dialog open={Boolean(selected)} onOpenChange={open => { if (!open) { setSelected(null); setDetail(null); } }}>
      <DialogContent className="max-h-[90vh] w-[95vw] max-w-2xl overflow-y-auto pt-8 sm:w-auto sm:pt-6"><DialogHeader><DialogTitle>{tx("Déclaration avec avis de contravention", "التصريح بإشعار المخالفة")}</DialogTitle><DialogDescription>{tx("Préparation locale : la saisie et le dépôt restent à effectuer sur le portail.", "تحضير محلي: يجب إدخال التصريح وإيداع الملف على البوابة.")}</DialogDescription></DialogHeader>
        {detailError ? <p role="alert">{tx("Impossible de charger ce dossier.", "تعذر تحميل هذا الملف.")}</p> : !detail ? <p role="status">{tx("Chargement…", "جارٍ التحميل…")}</p> : <div className="space-y-5">
          <p className="text-sm text-muted-foreground">{tx("Référence interne du dossier", "المرجع الداخلي للملف")} : <bdi>{detail.reference}</bdi></p>
          <TasrihPortalFields key={detail.id} mode="notice" initial={{ plate: detail.vehicle ? portalPlate(detail.vehicle, detail.vehicle.plate) : "", declaredType: driver?.type === "company" ? "company" : driver?.type === "individual" ? "individual" : "", firstName: driver?.firstName || "", lastName: driver?.lastName || "", companyName: driver?.companyName || "", ...resolveClientIdentity(driver || undefined), ...clientPortalAddress(driver || undefined), licenseNumber: driver?.licenseNumber || "", licenseCountry: driver?.licenseCountry || "", addressFr: driver?.address || "", city: driver?.city || "", email: driver?.email || "", gsm: toMoroccanNationalPhone(driver?.phone || "") || driver?.phone || "" }} />
          <section className="space-y-3 border-t border-border pt-4"><h3 className="font-semibold">{tx("PDF justificatif pour le portail", "ملف PDF الإثباتي للبوابة")}</h3><p className="text-sm text-muted-foreground">{tx("Réunissez le contrat, la pièce d’identité et le permis du conducteur dans un seul PDF. Pour une pièce recto verso, regroupez les deux faces dans son fichier.", "اجمع عقد الكراء ووثيقة الهوية ورخصة السياقة في ملف PDF واحد. اجمع وجهي كل وثيقة في ملفها عند الحاجة.")}</p>
            {detail.reservationId && !detail.hasSignedContract && <p className="text-sm text-warning">{tx("Le contrat de la réservation liée doit être signé pour générer le PDF.", "يجب توقيع عقد الحجز المرتبط لإنشاء ملف PDF.")}</p>}
            {!driver?.id && <p className="text-sm text-warning">{tx("Identifiez le conducteur dans le dossier d’infraction avant de générer le PDF.", "حدد السائق في ملف المخالفة قبل إنشاء PDF.")}</p>}
            <TasrihDocumentsSection scope={{ infractionId: detail.id, clientId: driver?.id }} checklistMode="driverDeclaration" hasContract={Boolean(detail.hasSignedContract)} allowBundle portalPreparation />
          </section>
          <Button asChild variant="outline"><a href={portalUrl} target="_blank" rel="noopener noreferrer">{tx("Ouvrir le portail", "فتح البوابة")}</a></Button>
        </div>}
      </DialogContent>
    </Dialog>
  </section>;
}
