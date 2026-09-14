"use client";

import { usePathname } from "next/navigation";
import { useI18n } from "@/components/site/i18n-provider";
import { WhatsAppGlyph } from "@/components/site/whatsapp-glyph";

const PHONE = process.env.NEXT_PUBLIC_WHATSAPP || "+212661412759";

/**
 * Bouton flottant WhatsApp — premium discret
 * - Vert #1FA855, ombre basse, pas d'animation rebondissante
 * - z-40 sous nav (z-50), safe-area iOS respectée
 * - Masqué sur tunnel réservation pour ne jamais masquer champ important
 */
export function FloatingWhatsApp({ phone }: { phone?: string }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const number = (phone || PHONE).replace(/[^0-9]/g, "");
  const href = `https://wa.me/${number}?text=${encodeURIComponent(t.common.whatsappMsg)}`;

  const isBookingFlow = pathname.startsWith("/reservation/") && !pathname.startsWith("/reservation/confirme");
  if (isBookingFlow) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.common.a11yWhatsapp}
      className="fixed right-4 z-40 inline-flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#1FA855] text-white shadow-lift ring-1 ring-black/10 transition-all duration-200 hover:brightness-[1.05] hover:shadow-deep active:scale-[0.96] sm:right-6 sm:h-14 sm:w-14"
      style={{ bottom: "calc(1rem + env(safe-area-inset-bottom, 0px))" }}
    >
      <WhatsAppGlyph className="h-6 w-6 sm:h-7 sm:w-7" />
    </a>
  );
}
