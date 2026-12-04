"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { brandCopy } from "@/lib/brand-copy";
import { Button } from "@/components/ui/button";

export function GoogleMapEmbed({
  query,
  height = 260,
}: {
  query: string;
  height?: number;
}) {
  const [show, setShow] = useState(false);
  const { t, locale } = useI18n();
  const c = brandCopy[locale];
  if (show)
    return (
      <iframe
        src={`https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=14&ie=UTF8&iwloc=&output=embed`}
        title={`${t.contact.mapTitle} — ${query}`}
        width="100%"
        height={height}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className="border border-border"
        allowFullScreen
      />
    );
  return (
    <div
      className="flex flex-col items-center justify-center gap-3 border border-border bg-muted px-4 text-center"
      style={{ minHeight: height }}
    >
      <MapPin
        size={27}
        strokeWidth={1.2}
        className="text-muted-foreground"
        aria-hidden="true"
      />
      <Button variant="outline" size="sm" onClick={() => setShow(true)}>
        {c.mapLoad}
      </Button>
      <p className="text-[length:var(--type-label-size)] text-muted-foreground">{c.mapNotice}</p>
    </div>
  );
}
