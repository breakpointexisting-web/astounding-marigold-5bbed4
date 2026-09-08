"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(data.error || "Identifiants invalides");
        setLoading(false);
        return;
      }

      if (data.token) {
        localStorage.setItem("atlas-session", data.token);
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Erreur de connexion. Réessaie.");
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "radial-gradient(circle at top, #1a1a1a 0%, #0a0a0a 55%, #000 100%)",
        padding: 24,
      }}
    >
      <div style={{ width: "100%", maxWidth: 380 }}>
        {/* Carte principale */}
        <div
          style={{
            background: "rgba(10, 10, 10, 0.75)",
            backdropFilter: "blur(14px)",
            border: "1px solid rgba(220, 38, 38, 0.2)",
            borderRadius: 20,
            padding: "40px 32px",
            boxShadow: "0 20px 60px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255,255,255,0.03)",
          }}
        >
          {/* Logo monogramme */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 32 }}>
            <div
              style={{
                width: 76,
                height: 76,
                borderRadius: "50%",
                background: "linear-gradient(145deg, #1a1a1a, #000)",
                border: "1.5px solid #dc2626",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 18,
                boxShadow: "0 8px 28px rgba(220, 38, 38, 0.35), inset 0 1px 0 rgba(255,255,255,0.05)",
              }}
            >
              <svg width="38" height="38" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 16.5V13l1.8-4.5A2 2 0 0 1 8.66 7h6.68a2 2 0 0 1 1.86 1.5L19 13v3.5"
                  stroke="#dc2626"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect x="3.5" y="13" width="17" height="5" rx="1.5" stroke="#dc2626" strokeWidth="1.6" />
                <circle cx="7.5" cy="18.5" r="1.4" fill="#dc2626" />
                <circle cx="16.5" cy="18.5" r="1.4" fill="#dc2626" />
              </svg>
            </div>
            <h1
              style={{
                color: "#fff",
                fontSize: 21,
                fontWeight: 700,
                margin: 0,
                letterSpacing: "0.04em",
                textAlign: "center",
              }}
            >
              AHMED <span style={{ color: "#dc2626" }}>RED</span> CARS
            </h1>
            <p style={{ color: "#6b6b6b", fontSize: 12, marginTop: 6, letterSpacing: "0.05em" }}>
              GESTION INTERNE — ACCÈS RÉSERVÉ
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 18 }}>
              <label style={{ color: "#9ca3af", fontSize: 12, fontWeight: 500, display: "block", marginBottom: 6, letterSpacing: "0.03em" }}>
                ADRESSE EMAIL
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="nom@ahmedredcars.ma"
                style={{
                  width: "100%",
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: "1px solid #2a2a2a",
                  background: "#111",
                  color: "#fff",
                  fontSize: 14,
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div style={{ marginBottom: 8 }}>
              <label style={{ color: "#9ca3af", fontSize: 12, fontWeight: 500, display: "block", marginBottom: 6, letterSpacing: "0.03em" }}>
                MOT DE PASSE
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                style={{
                  width: "100%",
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: "1px solid #2a2a2a",
                  background: "#111",
                  color: "#fff",
                  fontSize: 14,
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>

            {error && (
              <p style={{ color: "#f87171", fontSize: 13, marginTop: 12, marginBottom: 0 }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: "100%",
                padding: "13px",
                borderRadius: 10,
                border: "none",
                background: loading ? "#7f1d1d" : "linear-gradient(135deg, #dc2626, #991b1b)",
                color: "#fff",
                fontWeight: 600,
                fontSize: 14,
                letterSpacing: "0.03em",
                cursor: loading ? "default" : "pointer",
                marginTop: 22,
                boxShadow: "0 4px 18px rgba(220, 38, 38, 0.35)",
              }}
            >
              {loading ? "CONNEXION..." : "SE CONNECTER"}
            </button>
          </form>
        </div>

        {/* Footer credit */}
        <p style={{ textAlign: "center", color: "#4b4b4b", fontSize: 11, marginTop: 20, letterSpacing: "0.08em" }}>
          POWERED BY <span style={{ color: "#dc2626", fontWeight: 600 }}>SARHANE</span>
        </p>
      </div>
    </div>
  );
}