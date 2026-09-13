"use client";

import { useRef, useState } from "react";
import { AlertCircle, ArrowUpRight, CheckCircle2, Info } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { brandCopy } from "@/lib/brand-copy";
import { Button } from "@/components/ui/button";
import { Input, Textarea, FieldLabel } from "@/components/ui/input";

export function ContactForm() {
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  const [fields, setFields] = useState({
    name: "",
    email: "",
    phone: "",
    subject: "",
    message: "",
  });
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">(
    "idle",
  );
  const [demo, setDemo] = useState(false);
  const submitting = useRef(false);
  const update =
    (key: keyof typeof fields) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setFields((previous) => ({ ...previous, [key]: event.target.value }));
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setState("sending");
    try {
      const response = await fetch("/api/public/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...fields, phone: fields.phone || undefined }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error("Message not received");
      setDemo(!!data.demo);
      setState("sent");
    } catch {
      setState("error");
    } finally {
      submitting.current = false;
    }
  }
  if (state === "sent")
    return (
      <div role="status" className="border-t border-border pt-7">
        <div
          className={`form-feedback ${demo ? "form-feedback--info" : "form-feedback--success"}`}
        >
          {demo ? (
            <Info aria-hidden="true" />
          ) : (
            <CheckCircle2 aria-hidden="true" />
          )}
          <div>
            <strong className="font-medium">
              {demo ? c.demoContact : t.contact.form.sent}
            </strong>
            {!demo && <p className="mt-2">{t.contact.form.sentDesc}</p>}
          </div>
        </div>
        <Button
          variant="outline"
          className="mt-7"
          onClick={() => {
            setFields({
              name: "",
              email: "",
              phone: "",
              subject: "",
              message: "",
            });
            setState("idle");
          }}
        >
          {c.contactSendAnother}
          <ArrowUpRight className="directional" aria-hidden="true" />
        </Button>
      </div>
    );
  return (
    <form
      onSubmit={submit}
      className="space-y-6"
      aria-label={t.contact.sectionTitle}
    >
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="contact-name">{t.contact.form.name}</FieldLabel>
          <Input
            id="contact-name"
            name="name"
            autoComplete="name"
            required
            maxLength={120}
            value={fields.name}
            onChange={update("name")}
            placeholder={t.contact.form.namePh}
          />
        </div>
        <div>
          <FieldLabel htmlFor="contact-email">
            {t.contact.form.email}
          </FieldLabel>
          <Input
            id="contact-email"
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={180}
            value={fields.email}
            onChange={update("email")}
            placeholder={t.contact.form.emailPh}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="contact-phone">
            {t.contact.form.phone}
          </FieldLabel>
          <Input
            id="contact-phone"
            type="tel"
            name="tel"
            autoComplete="tel"
            maxLength={30}
            value={fields.phone}
            onChange={update("phone")}
            placeholder="+212 …"
          />
        </div>
        <div>
          <FieldLabel htmlFor="contact-subject">
            {t.contact.form.subject}
          </FieldLabel>
          <Input
            id="contact-subject"
            maxLength={160}
            value={fields.subject}
            onChange={update("subject")}
            placeholder={t.contact.form.subjectPh}
          />
        </div>
      </div>
      <div>
        <FieldLabel htmlFor="contact-message">
          {t.contact.form.message}
        </FieldLabel>
        <Textarea
          id="contact-message"
          required
          maxLength={4000}
          value={fields.message}
          onChange={update("message")}
          placeholder={t.contact.form.messagePh}
        />
      </div>
      {state === "error" && (
        <p role="alert" className="form-feedback form-feedback--error">
          <AlertCircle aria-hidden="true" />
          {t.contact.form.error}
        </p>
      )}
      <p className="form-help">{c.contactPrivacy}</p>
      <Button
        type="submit"
        size="lg"
        disabled={state === "sending"}
        className="w-full sm:w-auto"
      >
        {state === "sending" ? (
          <>
            <span className="spinner" aria-hidden="true" />
            {t.contact.form.sending}
          </>
        ) : (
          <>
            {t.contact.form.send}
            <ArrowUpRight className="directional" aria-hidden="true" />
          </>
        )}
      </Button>
    </form>
  );
}
