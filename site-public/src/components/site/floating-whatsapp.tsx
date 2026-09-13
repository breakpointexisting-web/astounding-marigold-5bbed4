"use client";

import { MessageCircle } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { brandCopy } from "@/lib/brand-copy";

export function FloatingWhatsApp({ phone }: { phone?: string }) {
  const { t, locale } = useI18n();
  const number = (
    phone ||
    process.env.NEXT_PUBLIC_WHATSAPP ||
    "+212 661 412759"
  ).replace(/\D/g, "");
  return (
    <a
      className="whatsapp-link"
      href={`https://wa.me/${number}?text=${encodeURIComponent(t.common.whatsappMsg)}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={brandCopy[locale].whatsapp}
    >
      <MessageCircle aria-hidden="true" />
      <span>WhatsApp</span>
    </a>
  );
}
