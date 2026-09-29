"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/shared/theme-toggle";

export default function LoginPage() {
  const router = useRouter();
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
          data?.error ||
            (res.status >= 500
              ? "Service de connexion temporairement indisponible. Réessayez dans quelques instants."
              : "Identifiants invalides")
        );
        setLoading(false);
        return;
      }

      // Le jeton est posé dans un cookie httpOnly (protection anti-XSS).
      router.push("/");
      router.refresh();
    } catch {
      setError("Erreur de connexion. Réessaie.");
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background">
      {/* Halo chaud subtil — l'ivoire en note de lumière, jamais en fond beige */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 0%, rgba(23,23,23,0.045), transparent 70%), radial-gradient(38% 38% at 90% 100%, rgba(124,100,64,0.09), transparent 70%)",
        }}
      />

      {/* Liseré rouge — signature de la marque */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-brand" />

      {/* Thème clair / sombre */}
      <div className="absolute right-3 top-3 z-20">
        <ThemeToggle />
      </div>

      <main className="relative z-10 flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12 mx-auto">
        {/* Marque */}
        <div className="mb-10 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-ink/10 bg-white shadow-[0_1px_2px_rgba(10,10,10,0.15)]">
            <img src="/logo-agence.png" alt="AHMED RED CARS" className="h-full w-full object-cover" />
          </div>
          <p className="mt-5 text-2xl font-extrabold tracking-tight">
            AHMED<span className="text-brand"> RED </span>CARS
          </p>
          <p className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.32em] text-muted-foreground">
            Agence automobile premium
          </p>
        </div>

        {/* Carte de connexion */}
        <div className="rounded-2xl border border-border/80 bg-card p-7 shadow-[0_24px_48px_-16px_rgba(10,10,10,0.18),0_6px_16px_-6px_rgba(10,10,10,0.08)]">
          <div className="flex items-center gap-3 border-b border-border pb-5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-muted-foreground">
              Accès sécurisé
            </p>
          </div>

          <h1 className="mt-6 text-3xl font-extrabold leading-tight tracking-tight">
            Connexion interne
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Connectez-vous pour gérer les réservations, les véhicules et les opérations de l'agence.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 flex flex-col gap-5">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Adresse email professionnelle
              </span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="prenom@ahmed-red-cars.ma"
                className="h-11 w-full rounded-lg border border-input bg-background px-3.5 text-[15px] outline-none transition-all placeholder:text-muted-foreground/60 hover:border-foreground/30 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Mot de passe
              </span>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-11 w-full rounded-lg border border-input bg-background px-3.5 pr-11 text-[15px] outline-none transition-all placeholder:text-muted-foreground/60 hover:border-foreground/30 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPassword ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><path d="m1 1 22 22" /></svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" /><circle cx="12" cy="12" r="3" /></svg>
                  )}
                </button>
              </div>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-[13px] text-muted-foreground">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-brand"
              />
              Se souvenir de moi
            </label>

            {error && (
              <p className="rounded-lg border border-brand-border bg-brand-soft px-3 py-2 text-[13px] font-medium text-brand">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-brand text-sm font-semibold uppercase tracking-[0.14em] text-brand-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(143,11,21,0.28)] transition-all hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.99] disabled:cursor-default disabled:opacity-60"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="10" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
              {loading ? "Connexion…" : "Se connecter"}
            </button>
          </form>

          <p className="mt-7 border-t border-border pt-5 text-center text-xs leading-relaxed text-muted-foreground">
            Accès strictement réservé au personnel autorisé.
            <br />
            Contactez votre administrateur pour obtenir un compte.
          </p>
        </div>
      </main>

      <footer className="relative z-10 pb-8 text-center text-[11px] uppercase tracking-[0.15em] text-muted-foreground">
        © 2026 AHMED RED CARS — Espace professionnel
      </footer>
    </div>
  );
}
