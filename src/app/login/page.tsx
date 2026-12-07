"use client";

import Image from "next/image";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { useI18n } from "@/lib/i18n";

import { AppIcon } from "@/components/shared/app-icon";

const loginCopy = {
  fr: {
    languageLabel: "Afficher l’interface en arabe",
    preferencesLabel: "Préférences d’affichage",
    secureAccess: "Accès sécurisé",
    identification: "Identification",
    title: "Bienvenue à bord",
    help: "Connectez-vous pour gérer les réservations, les véhicules et les opérations de l'agence.",
    email: "Adresse email professionnelle",
    emailPlaceholder: "prenom@ahmed-red-cars.ma",
    password: "Mot de passe",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    remember: "Se souvenir de moi",
    submit: "Se connecter",
    loading: "Connexion…",
    restricted: "Accès strictement réservé au personnel autorisé.",
    accountHelp: "Contactez votre administrateur pour obtenir un compte.",
    slogan: "L’espace de pilotage.",
    heroEyebrow: "Espace professionnel",
    heroText: "L’exigence automobile, pilotée avec précision.",
    vehicleAlt: "Hyundai Tucson en studio",
    signaturePrefix: "Powered by",
    serverError: "Service de connexion temporairement indisponible. Réessayez dans quelques instants.",
    invalidCredentials: "Identifiants invalides",
    invalidRequest: "Requête de connexion invalide",
    missingCredentials: "Email et mot de passe requis",
    networkError: "Erreur de connexion. Vérifiez votre réseau puis réessayez.",
  },
  ar: {
    languageLabel: "عرض الواجهة بالفرنسية",
    preferencesLabel: "تفضيلات العرض",
    secureAccess: "دخول آمن",
    identification: "التحقق من الهوية",
    title: "تسجيل الدخول الداخلي",
    help: "سجّل الدخول لإدارة الحجوزات والمركبات وعمليات الوكالة.",
    email: "البريد الإلكتروني المهني",
    emailPlaceholder: "prenom@ahmed-red-cars.ma",
    password: "كلمة المرور",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    remember: "تذكرني",
    submit: "تسجيل الدخول",
    loading: "جارٍ تسجيل الدخول…",
    restricted: "الدخول مخصص حصراً للموظفين المصرح لهم.",
    accountHelp: "تواصل مع المسؤول للحصول على حساب.",
    slogan: "وكالة سيارات فاخرة",
    heroEyebrow: "فضاء مهني",
    heroText: "التميّز في عالم السيارات، بإدارة دقيقة.",
    vehicleAlt: "هيونداي توسان",
    signaturePrefix: "Powered by",
    serverError: "خدمة تسجيل الدخول غير متاحة مؤقتاً. يرجى المحاولة بعد قليل.",
    invalidCredentials: "بيانات الدخول غير صحيحة",
    invalidRequest: "طلب تسجيل الدخول غير صالح",
    missingCredentials: "البريد الإلكتروني وكلمة المرور مطلوبان",
    networkError: "تعذّر الاتصال. تحقق من الشبكة ثم أعد المحاولة.",
  },
} as const;

function PublicSiteBrand({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`login-brand-lockup${compact ? " login-brand-lockup--compact" : ""}`}
      dir="ltr"
      aria-label="Ahmed Red Cars"
    >
      <svg
        className="login-brand-symbol"
        viewBox="0 0 35 40"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 35 17.5 5 32 35M9 24h17"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <path
          d="M17.5 21v7m0 4v5"
          stroke="currentColor"
          strokeWidth="2"
          className="login-brand-line"
        />
      </svg>
      <span className="login-brand-copy">
        <span className="login-brand-name">
          <span>AHMED</span>
          <span className="login-brand-accent">RED</span>
          <span>CARS</span>
        </span>
        <span className="login-brand-subtitle">LOCATION AUTOMOBILE · MAROC</span>
      </span>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { lang, setLang } = useI18n();
  const copy = loginCopy[lang];
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        // Même origine : le navigateur accepte bien le cookie httpOnly de
        // session renvoyé par l'API. L'expliciter évite toute ambiguïté si ce
        // formulaire est déplacé dans un autre composant ultérieurement.
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      // Une erreur d'infrastructure (proxy, fonction serverless…) peut encore
      // répondre en HTML. Ne laissons pas son échec de parsing masquer le
      // statut HTTP réel derrière le message réseau générique.
      const isJson = res.headers.get("content-type")?.includes("application/json");
      const data = isJson ? await res.json() : null;

      if (!res.ok || !data?.ok) {
        setError(
          data?.error || (res.status >= 500 ? "serverError" : "invalidCredentials")
        );
        setLoading(false);
        return;
      }

      // Le jeton est posé dans un cookie httpOnly (protection anti-XSS).
      router.push("/");
      router.refresh();
    } catch {
      setError("networkError");
      setLoading(false);
    }
  }

  return (
    <div className="login-page">

      <header className="login-topbar">
        <div className="login-mobile-brand">
          <PublicSiteBrand compact />
        </div>
        <div className="login-page-actions" aria-label={copy.preferencesLabel}>
          <button
            type="button"
            className="login-language-toggle"
            onClick={() => setLang(lang === "fr" ? "ar" : "fr")}
            aria-label={copy.languageLabel}
            aria-pressed={lang === "ar"}
            title={copy.languageLabel}
          >
            <AppIcon name="language" size="sm" aria-hidden="true" />
            <span>{lang === "fr" ? "AR" : "FR"}</span>
          </button>
          <ThemeToggle className="login-theme-toggle" />
        </div>
      </header>

      <main className="login-layout">
        <aside className="login-brand-panel" aria-label="Ahmed Red Cars">
          <Image
            src="/studio/tucson.webp"
            alt={copy.vehicleAlt}
            fill
            priority
            sizes="(min-width: 1024px) 56vw, 0px"
            className="login-hero-image"
          />
          <div className="login-hero-overlay" aria-hidden="true" />
          <div className="login-brand-content">
            <PublicSiteBrand />

            <div className="login-hero-copy">
              <p className="login-hero-eyebrow">
                <span aria-hidden="true" />
                {copy.heroEyebrow}
              </p>
              <p className="login-hero-title">{copy.slogan}</p>
              <p>{copy.heroText}</p>
            </div>
          </div>
        </aside>

        <section className="login-form-panel" aria-labelledby="login-title">
          <div className="login-card">
            <div className="login-security-strip">
              <span className="login-security-icon" aria-hidden="true">
                <AppIcon name="security" size="sm" />
              </span>
              <span>{copy.secureAccess}</span>
              <span className="login-security-status" aria-hidden="true" />
            </div>

            <div className="login-card-heading">
              <p className="login-section-index" aria-hidden="true">
                01&nbsp;&nbsp;/&nbsp;&nbsp;{copy.identification}
              </p>
              <h1 id="login-title">{copy.title}</h1>
              <p>{copy.help}</p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="login-form"
              aria-busy={loading}
            >
              <div className="login-field">
                <label htmlFor="email">{copy.email}</label>
                <div className="login-input-shell">
                  <AppIcon name="mail" size="sm" className="login-input-icon" aria-hidden="true" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={copy.emailPlaceholder}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "login-error" : undefined}
                  />
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="password">{copy.password}</label>
                <div className="login-input-shell">
                  <AppIcon name="lock" size="sm" className="login-input-icon" aria-hidden="true" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "login-error" : undefined}
                  />
                  <button
                    type="button"
                    className="login-password-toggle"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? copy.hidePassword : copy.showPassword}
                    aria-pressed={showPassword}
                    title={showPassword ? copy.hidePassword : copy.showPassword}
                  >
                    {showPassword ? (
                      <AppIcon name="hide" size="sm" aria-hidden="true" />
                    ) : (
                      <AppIcon name="view" size="sm" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <div
                  id="login-error"
                  className="login-field-error"
                  role={error ? "alert" : undefined}
                  aria-live="assertive"
                  aria-atomic="true"
                >
                  {error && <span>{(() => {
                    // Seuls les messages connus de l'API sont traduits ; un message inconnu reste intact.
                    const keys: Record<string, "serverError" | "invalidCredentials" | "invalidRequest" | "missingCredentials" | "networkError"> = {
                      serverError: "serverError", invalidCredentials: "invalidCredentials", networkError: "networkError",
                      "Identifiants invalides": "invalidCredentials", "Requête de connexion invalide": "invalidRequest",
                      "Email et mot de passe requis": "missingCredentials",
                      "Service de connexion temporairement indisponible. Réessayez dans quelques instants.": "serverError",
                    };
                    return keys[error] ? copy[keys[error]] : error;
                  })()}</span>}
                </div>
              </div>

              <label htmlFor="remember" className="login-remember">
                <input
                  id="remember"
                  name="remember"
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span aria-hidden="true" className="login-checkbox" />
                <span>{copy.remember}</span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="login-submit"
              >
                {loading ? (
                  <>
                    <AppIcon name="loading" size="sm" className="login-spinner" aria-hidden="true" />
                    <span>{copy.loading}</span>
                  </>
                ) : (
                  <>
                    <span>{copy.submit}</span>
                    <AppIcon name="arrow-right" size="sm" className="login-submit-arrow" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            <div className="login-card-footer">
              <p>
                {copy.restricted}
                <br />
                {copy.accountHelp}
              </p>
              <div className="login-powered" dir="ltr">
                <span>{copy.signaturePrefix}</span>
                <strong>Sarhane OldTech.No.Logic</strong>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
