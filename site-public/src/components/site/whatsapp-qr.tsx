"use client";

import { QRCodeSVG } from "qrcode.react";
import { useI18n } from "./i18n-provider";
import { cn } from "@/lib/utils";

export function WhatsAppQr({
  size = 120,
  className,
  phone,
}: {
  size?: number;
  className?: string;
  phone?: string;
}) {
  const { t } = useI18n();
  const number = (
    phone ||
    process.env.NEXT_PUBLIC_WHATSAPP ||
    "+212 661 412759"
  ).replace(/\D/g, "");
  const href = `https://wa.me/${number}?text=${encodeURIComponent(t.common.whatsappMsg)}`;
  return (
    <div className={cn(className)}>
      <a
        href={href}
        aria-label={t.common.a11yWhatsapp}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block border border-border bg-card p-3"
      >
        <QRCodeSVG
          value={href}
          size={size}
          fgColor="#242522"
          bgColor="#ffffff"
          level="M"
          marginSize={2}
          aria-hidden="true"
        />
      </a>
      <p className="mt-3 text-xs text-muted-foreground">
        {t.contact.whatsappScan}
      </p>
    </div>
  );
}
