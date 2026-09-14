import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <section className="band-dark relative flex min-h-[100svh] items-center justify-center overflow-hidden px-4 py-28 text-center text-ivory sm:px-6">
      <div className="absolute inset-x-0 top-0 h-0.5 bg-red" aria-hidden="true" />
      <div className="relative mx-auto max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3">
          <span className="h-px w-8 bg-red/60" aria-hidden="true" />
          <p className="text-[11px] font-semibold uppercase tracking-[0.20em] text-red-lift">Erreur 404</p>
          <span className="h-px w-8 bg-red/60" aria-hidden="true" />
        </div>
        <p className="font-display text-[4.5rem] font-extrabold leading-none tracking-[-0.05em] text-white/90 tnum sm:text-[5.5rem]" aria-hidden="true">
          404
        </p>
        <h1 className="mt-5 font-display text-[1.75rem] font-bold leading-[1.1] tracking-[-0.03em] text-white sm:text-[2rem]">Page introuvable</h1>
        <p className="mt-4 text-[14.5px] leading-[1.7] text-ivory/60">La page que vous cherchez n'existe pas ou a été déplacée. Notre flotte et nos services restent disponibles.</p>
        <div className="mt-10 flex flex-col items-center justify-center gap-3 min-[420px]:flex-row">
          <Link href="/" className="w-full min-[420px]:w-auto">
            <Button variant="secondary" size="lg" className="w-full min-[420px]:w-auto bg-white text-ink hover:bg-ivory border-white">
              <ArrowLeft className="h-4 w-4" />
              Retour à l'accueil
            </Button>
          </Link>
          <Link href="/vehicules" className="w-full min-[420px]:w-auto">
            <Button variant="primary" size="lg" className="w-full min-[420px]:w-auto">
              Voir la flotte
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
