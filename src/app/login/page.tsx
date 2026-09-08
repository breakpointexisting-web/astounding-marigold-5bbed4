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
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0f172a" }}>
      <form onSubmit={handleSubmit} style={{ background: "#1e293b", padding: 32, borderRadius: 12, width: 320 }}>
        <h1 style={{ color: "#fff", fontSize: 20, marginBottom: 24 }}>Connexion</h1>

        <label style={{ color: "#94a3b8", fontSize: 14 }}>Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={{ width: "100%", padding: 10, marginTop: 4, marginBottom: 16, borderRadius: 6, border: "1px solid #334155", background: "#0f172a", color: "#fff" }}
        />

        <label style={{ color: "#94a3b8", fontSize: 14 }}>Mot de passe</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          style={{ width: "100%", padding: 10, marginTop: 4, marginBottom: 16, borderRadius: 6, border: "1px solid #334155", background: "#0f172a", color: "#fff" }}
        />

        {error && <p style={{ color: "#f87171", fontSize: 14, marginBottom: 16 }}>{error}</p>}

        <button
          type="submit"
          disabled={loading}
          style={{ width: "100%", padding: 12, borderRadius: 6, border: "none", background: "#16a34a", color: "#fff", fontWeight: 600, cursor: "pointer" }}
        >
          {loading ? "Connexion..." : "Se connecter"}
        </button>
      </form>
    </div>
  );
}