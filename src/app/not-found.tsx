"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { AppIcon } from "@/components/shared/app-icon";

/* Page 404 — rendue dans le layout racine (donc dans <Providers>) :
   la langue et la direction viennent du système i18n existant, sans
   nouvelle clé : les libellés sont en dur ici, comme le fait la page
   de connexion (loginCopy) quand aucune clé n'existe.
   Comportement réel (middleware) : sans session, une route inconnue est
   redirigée vers /login — cette page ne s'affiche donc que connecté
   (ou sur les préfixes publics /login, /demo, /cockpit). */

const copy = {
  fr: {
    eyebrow: "AHMED RED CARS",
    code: "404",
    title: "Page introuvable",
    text: "La page demandée n'existe pas ou a été déplacée. Vérifiez l'adresse ou revenez au tableau de bord.",
    home: "Retour à l'accueil",
    help: "Si le problème persiste, contactez votre administrateur.",
  },
  ar: {
    eyebrow: "AHMED RED CARS",
    code: "404",
    title: "الصفحة غير موجودة",
    text: "الصفحة المطلوبة غير موجودة أو تم نقلها. تحقق من العنوان أو عد إلى لوحة التحكم.",
    home: "العودة إلى الصفحة الرئيسية",
    help: "إذا استمرت المشكلة، اتصل بالمسؤول.",
  },
} as const;

export default function NotFound() {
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
        <p
          aria-hidden="true"
          className="mt-6 font-mono text-7xl font-semibold leading-none tracking-tight text-ck-ink"
        >
          {c.code}
        </p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">{c.title}</h1>
        <p className="mt-3 text-ck-sm leading-relaxed text-ck-muted">{c.text}</p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-solid px-5 text-sm font-semibold text-on-brand transition-colors hover:bg-brand-solid-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-text/60"
          >
            <AppIcon name="arrow-left" size="sm" />
            {c.home}
          </Link>
          <p className="text-ck-sm text-ck-subtle">{c.help}</p>
        </div>
      </div>
    </main>
  );
}
