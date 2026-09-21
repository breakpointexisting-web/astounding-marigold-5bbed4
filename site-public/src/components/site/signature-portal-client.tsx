"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";
import { useI18n } from "./i18n-provider";
import { SignaturePad } from "./signature-pad";
import { formatMAD, formatDate } from "@/lib/format";
import { brandCopy } from "@/lib/brand-copy";
import { Button, ButtonLink } from "@/components/ui/button";

interface ContractData {
  reference: string;
  vehicle: { brand: string; model: string; plate: string } | null;
  startDate: string;
  endDate: string;
  days: number;
  pickupLocation: string | null;
  dropoffLocation: string | null;
  subtotalHT: number;
  tvaAmount: number;
  totalTTC: number;
  depositAmount: number;
  status: string;
  alreadySigned: boolean;
  signedAt: string | null;
}

export function InvalidSignature() {
  const { locale, t } = useI18n();
  return (
    <section className="section section-ivory">
      <div className="site-container !max-w-2xl">
        <div className="empty-state">
          <AlertCircle aria-hidden="true" />
          <h1 className="!text-4xl">
            {locale === "fr"
              ? "Ce lien n’est plus valide."
              : "هذا الرابط لم يعد صالحاً."}
          </h1>
          <p>
            {locale === "fr"
              ? "Le lien de signature est invalide ou a expiré. Notre équipe peut vous en envoyer un nouveau."
              : "رابط التوقيع غير صالح أو انتهت صلاحيته. يمكن لفريقنا إرسال رابط جديد."}
          </p>
          <ButtonLink href="/contact" variant="outline">
            {t.nav.contact}
            <ArrowUpRight className="directional" aria-hidden="true" />
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}

export function SignaturePortalClient({
  token,
  data,
}: {
  token: string;
  data: ContractData;
}) {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const [signature, setSignature] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">(
    "idle",
  );
  const inFlight = useRef(false);
  const signed = data.alreadySigned || state === "done";
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!signature || !consent || inFlight.current) return;
    inFlight.current = true;
    setState("sending");
    try {
      const response = await fetch(
        `/api/public/signature/${encodeURIComponent(token)}/sign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ signature }),
        },
      );
      if (!response.ok) throw new Error("Signature rejected");
      setState("done");
    } catch {
      setState("error");
    } finally {
      inFlight.current = false;
    }
  }
  return (
    <section className="section section-ivory">
      <div className="site-container !max-w-[820px]">
        <div className="document-sheet">
          {signed ? (
            <div role="status">
              <CheckCircle2
                size={36}
                strokeWidth={1.3}
                className="text-success"
                aria-hidden="true"
              />
              <h1 className="mt-6">{t.signature.signed}</h1>
              <p className="mt-5 text-sm text-muted-foreground">
                {t.signature.signedDesc}
              </p>
              <p className="mt-6 border-y border-border py-4 font-mono text-brand">
                {data.reference}
              </p>
              <ButtonLink href="/" className="mt-8">
                {c.home}
              </ButtonLink>
            </div>
          ) : (
            <>
              <p className="eyebrow">
                <FileText size={15} aria-hidden="true" />
                {data.reference}
              </p>
              <h1 className="mt-6">{t.signature.title}</h1>
              <p className="mt-5 text-sm text-muted-foreground">
                {t.signature.lead}
              </p>
              <section className="mt-8 border-y border-border py-7">
                <h2>{t.signature.contractTitle}</h2>
                <dl className="mt-5 space-y-5 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {t.signature.vehicle}
                    </dt>
                    <dd className="mt-1 font-medium">
                      {data.vehicle
                        ? `${data.vehicle.brand} ${data.vehicle.model}`
                        : t.signature.vehicle}
                      {data.vehicle?.plate && (
                        <span
                          className="ms-3 font-mono text-xs font-normal text-muted-foreground"
                          dir="ltr"
                        >
                          {data.vehicle.plate}
                        </span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {t.signature.period}
                    </dt>
                    <dd className="mt-1">
                      {formatDate(data.startDate)} — {formatDate(data.endDate)}
                    </dd>
                  </div>
                  {data.pickupLocation && (
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t.booking.pickup}
                      </dt>
                      <dd className="mt-1">{data.pickupLocation}</dd>
                    </div>
                  )}
                </dl>
                <table className="price-table">
                  <caption className="sr-only">{t.signature.total}</caption>
                  <tbody>
                    <tr>
                      <th scope="row">TVA</th>
                      <td>{formatMAD(data.tvaAmount)}</td>
                    </tr>
                    <tr>
                      <th scope="row">{t.signature.total}</th>
                      <td className="text-xl font-medium">
                        {formatMAD(data.totalTTC)}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row">{t.signature.deposit}</th>
                      <td>{formatMAD(data.depositAmount)}</td>
                    </tr>
                  </tbody>
                </table>
              </section>
              <section className="my-7">
                <h3 className="flex items-center gap-2">
                  <ShieldCheck size={17} aria-hidden="true" />
                  {t.signature.termsTitle}
                </h3>
                <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
                  {t.signature.termsText}
                </p>
              </section>
              <form onSubmit={submit}>
                <SignaturePad
                  onChange={setSignature}
                  placeholder={t.signature.signHere}
                />
                <label className="booking-legal my-6">
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                  />
                  <span>
                    {locale === "fr"
                      ? "J’ai pris connaissance du récapitulatif et des conditions ci-dessus et j’accepte de signer ce contrat."
                      : "اطلعت على الملخص والشروط أعلاه وأوافق على توقيع هذا العقد."}
                  </span>
                </label>
                {state === "error" && (
                  <p
                    role="alert"
                    className="form-feedback form-feedback--error mb-5"
                  >
                    <AlertCircle aria-hidden="true" />
                    {t.signature.error}
                  </p>
                )}
                <Button
                  type="submit"
                  variant="red"
                  size="lg"
                  className="w-full"
                  disabled={!signature || !consent || state === "sending"}
                >
                  {state === "sending" ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      {t.signature.signing}
                    </>
                  ) : (
                    t.signature.signBtn
                  )}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
