"use client";

import { useEffect, useSyncExternalStore } from "react";

/* Erreur du layout racine lui-même : cette page REMPLACE le layout, elle
   ne peut donc pas utiliser <Providers> ni le contexte i18n. Elle rend
   ses propres <html>/<body> avec un style en ligne minimal (aucune
   dépendance au CSS du design system, qui peut ne pas être chargé) et
   choisit FR/AR en lisant la même clé localStorage que I18nProvider
   (« app-lang ») — FR par défaut au premier rendu, sans nouvelle clé
   i18n. « Réessayer » appelle reset() ; à défaut, le lien recharge « / ». */

const copy = {
  fr: {
    eyebrow: "AHMED RED CARS",
    title: "Quelque chose s'est mal passé",
    text: "L'application n'a pas pu se charger. Réessayez, ou revenez à l'accueil.",
    retry: "Réessayer",
    home: "Retour à l'accueil",
  },
  ar: {
    eyebrow: "AHMED RED CARS",
    title: "حدث خطأ غير متوقع",
    text: "تعذر تحميل التطبيق. حاول مجددًا، أو عد إلى الصفحة الرئيسية.",
    retry: "إعادة المحاولة",
    home: "العودة إلى الصفحة الرئيسية",
  },
} as const;

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const lang = useSyncExternalStore<"fr" | "ar">(
    () => () => {},
    () => {
      try {
        return localStorage.getItem("app-lang") === "ar" ? "ar" : "fr";
      } catch {
        return "fr";
      }
    },
    () => "fr",
  );
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const c = copy[lang];
  void error;

  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      <body>
        <style>{`
          body { margin: 0; background: #FFFFFF; color: #12151B;
            font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
            -webkit-font-smoothing: antialiased; }
          main { min-height: 100dvh; display: flex; align-items: center; justify-content: center;
            padding: 3rem 1rem; box-sizing: border-box; }
          .card { width: 100%; max-width: 28rem; text-align: center; }
          .eyebrow { font-size: 0.6875rem; font-weight: 600; letter-spacing: 0.18em; color: #656E7C; }
          h1 { font-size: 1.5rem; font-weight: 600; letter-spacing: -0.01em; margin: 1rem 0 0; }
          p { font-size: 0.875rem; line-height: 1.6; color: #4E5765; margin: 0.75rem 0 0; }
          .actions { margin-top: 2rem; display: flex; flex-direction: column; align-items: center; gap: 0.75rem; }
          .primary { display: inline-flex; height: 2.75rem; align-items: center; border: 0; border-radius: 999px;
            background: #8E1B2B; color: #FFFFFF; padding: 0 1.25rem; font: inherit; font-size: 0.875rem;
            font-weight: 600; cursor: pointer; text-decoration: none; }
          .primary:hover { background: #7A1624; }
          .ghost { color: #12151B; font-size: 0.875rem; font-weight: 600; text-decoration: none; }
        `}</style>
        <main>
          <div className="card">
            <p className="eyebrow">{c.eyebrow}</p>
            <h1>{c.title}</h1>
            <p>{c.text}</p>
            <div className="actions">
              <button type="button" className="primary" onClick={() => reset()}>
                {c.retry}
              </button>
              <a className="ghost" href="/">
                {c.home}
              </a>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
