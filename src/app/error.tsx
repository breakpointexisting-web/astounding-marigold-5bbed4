"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { AppIcon } from "@/components/shared/app-icon";

/* Boundary d'erreur du routeur — rendue dans le layout racine (donc dans
   <Providers>) : langue et direction via le système i18n existant, sans
   nouvelle clé (libellés en dur ici, comme la page de connexion).
   « Réessayer » appelle reset() : Next.js retente le rendu du segment
   en échec, sans rechargement complet de la page. */

const copy = {
  fr: {
    eyebrow: "AHMED RED CARS",
    title: "Quelque chose s'est mal passé",
    text: "Une erreur inattendue a interrompu l'affichage de cette page. Vos données ne sont pas concernées : réessayez, ou revenez au tableau de bord.",
    retry: "Réessayer",
    home: "Retour à l'accueil",
    reference: "Référence de l'erreur",
  },
  ar: {
    eyebrow: "AHMED RED CARS",
    title: "حدث خطأ غير متوقع",
    text: "أدى خطأ غير متوقع إلى مقاطعة عرض هذه الصفحة. بياناتك غير معنية: حاول مجددًا، أو عد إلى لوحة التحكم.",
    retry: "إعادة المحاولة",
    home: "العودة إلى الصفحة الرئيسية",
    reference: "مرجع الخطأ",
  },
} as const;

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { lang, dir } = useI18n();
  const c = copy[lang];

  return (
    <main
      dir={dir}
      className="flex min-h-dvh items-center justify-center bg-ck-bg px-4 py-12 text-ck-ink"
    >
      <div className="w-full max-w-md text-center">
        <p className="text-ck-meta font-semibold tracking-[0.18em] text-ck-muted">
          {c.eyebrow}
        </p>
        <span
          aria-hidden="true"
          className="mx-auto mt-6 flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger-text"
        >
          <AppIcon name="alert" size="md" />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">{c.title}</h1>
        <p className="mt-3 text-ck-sm leading-relaxed text-ck-muted">{c.text}</p>
        {error?.digest ? (
          <p className="mt-4 font-mono text-ck-sm text-ck-subtle">
            {c.reference} : {error.digest}
          </p>
        ) : null}
        <div className="mt-8 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-solid px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-solid-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text/60"
          >
            <AppIcon name="refresh" size="sm" />
            {c.retry}
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-ck-ink transition-colors hover:bg-ck-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text/60"
          >
            <AppIcon name="arrow-left" size="sm" />
            {c.home}
          </Link>
        </div>
      </div>
    </main>
  );
}
