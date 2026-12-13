"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n";

type Entry = { id?:string; label?:string; category:string; status:string; startsOn:string; endsBefore:string; amountHT?:string };
type Data = { vehicles:{id:string;label:string}[]; thresholds:Record<string,string|null>|null; costs:Entry[]; coverage:Entry[] };
const categories = [
  ["insurance","Assurance","التأمين"],["vignette","Vignette","الضريبة السنوية"],["inspection","Visite technique","الفحص التقني"],
  ["financing_interest","Intérêts de financement","فوائد التمويل"],["amortization","Amortissement","الإهلاك"],
  ["lease_payment","Crédit-bail","الإيجار التمويلي"],["other","Autres dépenses","نفقات أخرى"],
] as const;
const coverageCategories = [
  ...categories.filter(c=>!["financing_interest","amortization","lease_payment"].includes(c[0])),
  ["financing","Financement","التمويل"],["maintenance","Maintenance","الصيانة"],["claim","Sinistres","الحوادث"],["infraction","Infractions","المخالفات"],
] as const;
const thresholdLabels = [
  ["lossBelowHT","Marge déficitaire sous (MAD HT)","هامش الخسارة تحت (درهم)"],
  ["profitableFromHT","Marge rentable à partir de (MAD HT)","هامش الربح ابتداء من (درهم)"],
  ["underutilizationPct","Sous-utilisation sous (%)","استخدام منخفض تحت (%)"],
  ["troughPct","Creux sous (% occupé)","فترة هادئة تحت (٪ مشغول)"],
  ["peakPct","Pic à partir de (% occupé)","الذروة ابتداء من (٪ مشغول)"],
] as const;
const styles="min-h-10 w-full min-w-0 rounded-md border bg-background px-2 py-1";
const blankToNull=(v:FormDataEntryValue|null)=>String(v??"").trim() || null;

export function FinanceConfig({ agencyId, canEdit, onSaved }:{agencyId:string;canEdit:boolean;onSaved:()=>void}) {
  const {lang}=useI18n();
  const ar=lang==="ar";
  const l=(fr:string,arabic:string)=>ar?arabic:fr;
  const [vehicle,setVehicle]=useState("");
  const [page,setPage]=useState(0);
  const [data,setData]=useState<Data|null>(null);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [saving,setSaving]=useState(false);
  const [frequency,setFrequency]=useState("once");
  const [category,setCategory]=useState("insurance");
  const [source,setSource]=useState("invoice");
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();
    fetch("/api/finance/config",{method:"POST",headers:{"Content-Type":"application/json"},signal:abort.signal,
      body:JSON.stringify({action:"read",agencyId,vehicleId:vehicle || undefined,page})})
      .then(async res=>{if(!res.ok)throw Error(); return res.json() as Promise<Data>;})
      .then(next=>{if(!abort.signal.aborted){setData(next);setError("");}})
      .catch(()=>{if(!abort.signal.aborted){setData(null);setError(l("Configuration indisponible.","الإعدادات غير متاحة."));}});
    return ()=>abort.abort();
  },[agencyId,vehicle,page,refresh,ar]);
  async function submit(event:FormEvent<HTMLFormElement>, action:"cost"|"coverage"|"thresholds") {
    event.preventDefault();
    const form=event.currentTarget, fields=new FormData(form);
    const text=(key:string)=>String(fields.get(key)??"").trim();
    const payload = action==="cost" ? {action,agencyId,vehicleId:vehicle,label:text("label"),category:text("category"),
      amountHT:text("amountHT"),source:text("source"),status:text("status"),frequency:text("frequency"),
      startsOn:text("startsOn"),endsBefore:text("endsBefore"),evidenceRef:blankToNull(fields.get("evidenceRef")),
      expenseId:blankToNull(fields.get("expenseId")),confirmedDistinct:fields.get("confirmedDistinct")==="on"} :
      action==="coverage" ? {action,agencyId,vehicleId:vehicle,category:text("category"),
        startsOn:text("startsOn"),endsBefore:text("endsBefore"),status:text("status")} :
      {action,agencyId,...Object.fromEntries(thresholdLabels.map(([name])=>[name,blankToNull(fields.get(name))]))};
    setSaving(true);setError("");setMessage("");
    try {
      const response=await fetch("/api/finance/config",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
      const body=await response.json();
      if(!response.ok)throw Error(body.error);
      setMessage(l("Enregistré.","تم الحفظ."));form.reset();setRefresh(n=>n+1);onSaved();
    } catch(e) { setError(e instanceof Error ? e.message : l("Enregistrement impossible.","تعذر الحفظ.")); }
    finally { setSaving(false); }
  }
  const options=(items:readonly (readonly [string,string,string])[])=>items.map(([id,fr,arabic])=><option key={id} value={id}>{l(fr,arabic)}</option>);
  return <section className="space-y-4 rounded-lg border p-3" aria-labelledby="finance-config-title">
    <h2 id="finance-config-title" className="text-lg font-semibold">{l("Coûts et seuils","التكاليف والحدود")}</h2>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {!data ? <p role="status">{l("Chargement…","جار التحميل…")}</p> : <>
      {canEdit && <details>
        <summary className="cursor-pointer font-medium">{l("Configurer les seuils de cette agence","إعداد حدود الوكالة")}</summary>
        <p className="mt-1 text-sm">{l("Un champ vide désactive son alerte.","الحقل الفارغ يعطل التنبيه.")}</p>
        <form key={JSON.stringify(data.thresholds)} className="mt-2 grid gap-2 md:grid-cols-2" onSubmit={e=>void submit(e,"thresholds")}>
          {thresholdLabels.map(([name,fr,arabic])=><label key={name} className="grid gap-1 text-sm">{l(fr,arabic)}
            <Input type="number" step="0.01" min={name.endsWith("Pct")?"0":undefined} max={name.endsWith("Pct")?"100":undefined}
              name={name} defaultValue={data.thresholds?.[name]??""}/></label>)}
          <Button disabled={saving}>{l("Enregistrer les seuils","حفظ الحدود")}</Button>
        </form>
      </details>}
      <label className="grid gap-1 text-sm">{l("Véhicule","المركبة")}
        <select className={styles} value={vehicle} onChange={e=>{setVehicle(e.target.value);setPage(0);setData(null);}}>
          <option value="">{l("Choisir un véhicule","اختر مركبة")}</option>{data.vehicles.map(v=><option value={v.id} key={v.id}>{v.label}</option>)}
        </select>
      </label>
      {vehicle && <>
        <h3 className="font-medium">{l("Coûts déclarés","التكاليف المسجلة")}</h3>
        {data.costs.length===0 ? <p>{l("Aucun coût déclaré.","لا توجد تكاليف مسجلة.")}</p> :
          <ul className="space-y-2">{data.costs.slice(0,25).map(c=><li className="rounded border p-2 text-sm" key={c.id}>
            <strong>{c.label}</strong> · <bdi>{c.amountHT === undefined ? "—" : new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(c.amountHT)) + " MAD HT"}</bdi> · {c.status==="estimated"?l("Estimé","تقديري"):l("Justifié","موثق")}
            <span className="block"><bdi>{c.startsOn} → {c.endsBefore}</bdi> ({l("fin exclue","نهاية غير مشمولة")})</span>
          </li>)}</ul>}
        <h3 className="font-medium">{l("Couverture attestée","التغطية المعتمدة")}</h3>
        {data.coverage.length===0 ? <p>{l("Aucune catégorie attestée.","لم يتم اعتماد أي فئة.")}</p> :
          <ul className="text-sm">{data.coverage.slice(0,25).map(c=><li key={c.category+c.startsOn}>
            {coverageCategories.find(x=>x[0]===c.category)?.[ar?2:1]??c.category} · {c.status==="attested"?l("Données vérifiées","البيانات متحققة"):l("Sans objet","غير منطبق")} · <bdi>{c.startsOn} → {c.endsBefore}</bdi>
          </li>)}</ul>}
        {(page>0 || data.costs.length>25 || data.coverage.length>25) && <div className="flex gap-2">
          <Button variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>{l("Précédent","السابق")}</Button>
          <Button variant="outline" disabled={data.costs.length<26 && data.coverage.length<26} onClick={()=>setPage(p=>p+1)}>{l("Suivant","التالي")}</Button>
        </div>}
        {canEdit && <>
          <details><summary className="cursor-pointer font-medium">{l("Ajouter un coût","إضافة تكلفة")}</summary>
            <p className="mt-1 text-sm">{l("Saisissez uniquement les coûts absents des maintenances et sinistres. La fin est exclue.","أدخل التكاليف غير الموجودة في الصيانة والحوادث فقط. النهاية غير مشمولة.")}</p>
            <form className="mt-2 grid gap-2 md:grid-cols-2" onSubmit={e=>void submit(e,"cost")}>
              <label>{l("Libellé","البيان")}<Input name="label" required maxLength={180}/></label>
              <label>{l("Catégorie","الفئة")}<select className={styles} name="category" value={category} onChange={e=>{setCategory(e.target.value);if(e.target.value==="lease_payment")setFrequency("monthly");}}>{options(categories)}</select></label>
              <label>{l("Montant HT par période (MAD)","المبلغ دون ضريبة لكل فترة")}<Input name="amountHT" type="number" min="0" step="0.01" required/></label>
              <label>{l("Périodicité","الدورية")}<select className={styles} name="frequency" value={frequency} onChange={e=>setFrequency(e.target.value)}>
                <option value="once">{l("Une fois","مرة واحدة")}</option><option value="monthly">{l("Mensuelle","شهرية")}</option><option value="quarterly">{l("Trimestrielle","كل ثلاثة أشهر")}</option><option value="annual">{l("Annuelle","سنوية")}</option>
              </select></label>
              <label>{l("Début inclus","تاريخ البداية")}<Input name="startsOn" type="date" required/></label>
              <label>{l("Fin exclue","تاريخ النهاية غير مشمول")}<Input name="endsBefore" type="date" required/></label>
              <label>{l("Source déclarée","المصدر")}<select className={styles} name="source" value={source} onChange={e=>setSource(e.target.value)}>
                <option value="invoice">{l("Facture","فاتورة")}</option><option value="contract">{l("Contrat","عقد")}</option><option value="estimate">{l("Estimation","تقدير")}</option>
              </select></label>
              <label>{l("Statut","الحالة")}<select className={styles} name="status" key={source}>
                {source!=="estimate" && <option value="justified">{l("Justifié","موثق")}</option>}<option value="estimated">{l("Estimé","تقديري")}</option>
              </select></label>
              <label>{l("Référence de pièce (facultatif)","مرجع المستند (اختياري)")}<Input name="evidenceRef" maxLength={250}/></label>
              <label>{l("Identifiant de dépense existante liée (facultatif)","معرف المصروف المرتبط (اختياري)")}<Input name="expenseId"/></label>
              <label className="flex items-start gap-2 text-sm md:col-span-2"><input name="confirmedDistinct" type="checkbox" required/>
                {l("Je confirme que ce coût ne figure pas déjà dans une maintenance, un sinistre ou une autre dépense non liée.","أؤكد أن هذه التكلفة غير مسجلة بالفعل في الصيانة أو الحوادث أو مصروف آخر.")}</label>
              <Button disabled={saving}>{l("Ajouter le coût","إضافة التكلفة")}</Button>
            </form>
          </details>
          <details><summary className="cursor-pointer font-medium">{l("Attester une catégorie","اعتماد فئة")}</summary>
            <p className="mt-1 text-sm">{l("Attestez seulement après vérification des coûts pour toute la période. Les périodes ne peuvent pas se chevaucher.","أكد فقط بعد التحقق من تكاليف الفترة بأكملها. لا يمكن تداخل الفترات.")}</p>
            <form className="mt-2 grid gap-2 md:grid-cols-2" onSubmit={e=>void submit(e,"coverage")}>
              <label>{l("Catégorie","الفئة")}<select className={styles} name="category">{options(coverageCategories)}</select></label>
              <label>{l("Résultat","النتيجة")}<select className={styles} name="status"><option value="attested">{l("Coûts vérifiés","التكاليف متحققة")}</option><option value="not_applicable">{l("Sans objet","غير منطبق")}</option></select></label>
              <label>{l("Début inclus","البداية")}<Input name="startsOn" type="date" required/></label>
              <label>{l("Fin exclue","النهاية غير مشمولة")}<Input name="endsBefore" type="date" required/></label>
              <Button disabled={saving}>{l("Enregistrer l’attestation","حفظ الاعتماد")}</Button>
            </form>
          </details>
        </>}
      </>}
    </>}
  </section>;
}
