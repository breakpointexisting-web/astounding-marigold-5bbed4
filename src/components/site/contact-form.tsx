"use client";

import { useState } from "react";
import { Send, CircleCheck, Loader2, TriangleAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea, FieldLabel } from "@/components/ui/input";
import { useI18n } from "@/components/site/i18n-provider";

export function ContactForm() {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/public/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      if (res.ok) {
        setSent(true);
      } else {
        setError("Erreur lors de l'envoi. Réessayez.");
      }
    } catch {
      setError("Erreur de connexion. Réessayez.");
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-ok-border bg-ok-bg px-6 py-14 text-center" role="status">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-ok text-white">
          <CircleCheck className="h-6 w-6" strokeWidth={2} />
        </div>
        <h3 className="mt-5 font-display text-[17px] font-bold tracking-[-0.02em] text-foreground">{t.contact.form.sent}</h3>
        <p className="mt-2 max-w-sm text-[13.5px] leading-[1.6] text-foreground-soft">{t.contact.form.sentDesc.replace("{name}", name)}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel required>{t.contact.form.name}</FieldLabel>
          <Input value={name} onChange={(e) => setName(e.target.value)} required placeholder={t.contact.form.namePh} autoComplete="name" />
        </div>
        <div>
          <FieldLabel required>{t.contact.form.email}</FieldLabel>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder={t.contact.form.emailPh} autoComplete="email" dir="ltr" />
        </div>
        <div>
          <FieldLabel>{t.contact.form.phone}</FieldLabel>
          <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t.contact.form.phonePh} autoComplete="tel" dir="ltr" />
        </div>
        <div>
          <FieldLabel>{t.contact.form.subject}</FieldLabel>
          <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={t.contact.form.subjectPh} />
        </div>
      </div>
      <div>
        <FieldLabel required>{t.contact.form.message}</FieldLabel>
        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} required placeholder={t.contact.form.messagePh} className="min-h-[120px]" />
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-[13px] font-medium leading-5 text-danger">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Button type="submit" variant="primary" size="md" disabled={loading} className="gap-2">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" strokeWidth={2} />}
          {loading ? t.contact.form.sending : t.contact.form.send}
        </Button>
        <p className="flex items-center gap-1.5 text-[11px] leading-4 text-foreground-faint">
          <ShieldCheck className="h-3.5 w-3.5" />
          Données temporaires conservées • Réponse rapide
        </p>
      </div>
    </form>
  );
}
