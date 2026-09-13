"use client";

import { AlertCircle } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { useI18n } from "@/components/site/i18n-provider";
import { brandCopy } from "@/lib/brand-copy";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { locale } = useI18n();
  const c = brandCopy[locale];
  return (
    <section className="section section-ivory">
      <div className="site-container !max-w-3xl">
        <div className="empty-state" role="alert">
          <AlertCircle aria-hidden="true" />
          <h1 className="!text-5xl">{c.errorTitle}</h1>
          <p>{c.errorDesc}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={reset}>{c.retry}</Button>
            <ButtonLink href="/" variant="outline">
              {c.home}
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
