"use client";

// =============================================================================
// Sinistres — phase 3 : CROQUIS DU CONSTAT (case 13 de l'imprimé).
//
// Surface de dessin tactile destinée au bord de la route : tracé au doigt
// ou au stylet, annulation du dernier trait, effacement complet.
//
// Choix techniques :
//  - le fond est peint EN BLANC sur le canvas lui-même (et pas seulement en
//    CSS) : le PNG exporté part dans un PDF à fond blanc, il ne doit donc
//    jamais être transparent ni suivre le thème ;
//  - l'encre est une couleur FIXE (encre foncée), pour la même raison ;
//  - les traits sont conservés en mémoire (tableau de points) plutôt que
//    rasterisés : c'est ce qui permet l'annulation trait par trait et un
//    re-rendu net après redimensionnement.
// =============================================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { AppIcon } from "@/components/shared/app-icon";
import type { Lang } from "@/lib/sinistres/declaration";

/** Rapport largeur / hauteur de la case croquis du PDF. */
const RATIO = 16 / 9;
/* Encre du croquis — encre neutre #171717 (tokens du thème clair). */
const COULEUR_ENCRE = "#171717"; // --ck-ink
const EPAISSEUR = 2.4;

type Trait = { x: number; y: number }[];

interface Props {
  valeur: string | null;
  onChange: (dataUrl: string | null) => void;
  lang: Lang;
  lectureSeule?: boolean;
}

export function SinistreCroquis({ valeur, onChange, lang, lectureSeule }: Props) {
  const ar = lang === "ar";
  const tx = (fr: string, arabic: string) => (ar ? arabic : fr);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const traitsRef = useRef<Trait[]>([]);
  const traitCourant = useRef<Trait | null>(null);
  const [dessine, setDessine] = useState(false);
  const [vide, setVide] = useState(true);

  /** Redessine tout : fond blanc puis chaque trait. */
  const rendre = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const ratio = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = Math.round(w / RATIO);
    const pw = Math.round(w * ratio);
    const ph = Math.round(h * ratio);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
      canvas.style.height = `${h}px`;
    }

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);

    // Repère discret : aide à placer les véhicules sans alourdir le PDF.
    ctx.strokeStyle = "#E5E5E5"; // --ck-line
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo((w / 4) * i, 0);
      ctx.lineTo((w / 4) * i, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, (h / 4) * i);
      ctx.lineTo(w, (h / 4) * i);
      ctx.stroke();
    }

    ctx.strokeStyle = COULEUR_ENCRE;
    ctx.lineWidth = EPAISSEUR;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Les points sont stockés en proportions (0 → 1) : le croquis survit
    // à une rotation de tablette ou à un changement de largeur.
    for (const trait of traitsRef.current) {
      if (trait.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(trait[0].x * w, trait[0].y * h);
      for (const p of trait.slice(1)) ctx.lineTo(p.x * w, p.y * h);
      if (trait.length === 1) ctx.lineTo(trait[0].x * w + 0.1, trait[0].y * h);
      ctx.stroke();
    }
  }, []);

  // Hydratation depuis une valeur existante : on ne peut pas reconstituer
  // les traits d'un PNG, on l'affiche donc tel quel tant qu'on n'y touche pas.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    rendre();
    if (valeur && traitsRef.current.length === 0) {
      const img = new Image();
      img.onload = () => {
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.clientWidth, canvas.clientWidth / RATIO);
        setVide(false);
      };
      img.src = valeur;
    }
    const observer = new ResizeObserver(() => rendre());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [rendre, valeur]);

  function positionner(e: React.PointerEvent): { x: number; y: number } {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  }

  function publier() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (traitsRef.current.length === 0) {
      onChange(null);
      setVide(true);
      return;
    }
    onChange(canvas.toDataURL("image/png"));
    setVide(false);
  }

  function commencer(e: React.PointerEvent) {
    if (lectureSeule) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    traitCourant.current = [positionner(e)];
    traitsRef.current.push(traitCourant.current);
    setDessine(true);
  }

  function continuer(e: React.PointerEvent) {
    if (!dessine || !traitCourant.current) return;
    e.preventDefault();
    traitCourant.current.push(positionner(e));
    rendre();
  }

  function terminer() {
    if (!dessine) return;
    setDessine(false);
    traitCourant.current = null;
    publier();
  }

  function annulerDernier() {
    traitsRef.current.pop();
    rendre();
    publier();
  }

  function effacer() {
    traitsRef.current = [];
    rendre();
    onChange(null);
    setVide(true);
  }

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-xl bg-surface-card">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={tx("Croquis du constat — zone de dessin tactile", "رسم المحضر — منطقة رسم باللمس")}
          className={cnTouch(lectureSeule)}
          onPointerDown={commencer}
          onPointerMove={continuer}
          onPointerUp={terminer}
          onPointerLeave={terminer}
          onPointerCancel={terminer}
        />
        {vide && !lectureSeule && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="h-meta px-6 text-center">
              {tx(
                "Tracez la position des véhicules au moment du choc : voies, sens de circulation, signalisation.",
                "ارسم وضعية المركبات لحظة الصدم: المسارات، اتجاه السير، علامات التشوير."
              )}
            </p>
          </div>
        )}
      </div>

      {!lectureSeule && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={annulerDernier}>
            <AppIcon name="remove" size="sm" className="me-1.5" />
            {tx("Annuler le dernier trait", "تراجع عن آخر خط")}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={effacer}>
            <AppIcon name="delete" size="sm" className="me-1.5" />
            {tx("Tout effacer", "مسح الكل")}
          </Button>
        </div>
      )}
    </div>
  );
}

/** `touch-none` empêche le navigateur de faire défiler pendant le tracé. */
function cnTouch(lectureSeule?: boolean): string {
  return [
    "block w-full touch-none",
    lectureSeule ? "cursor-default" : "cursor-crosshair",
  ].join(" ");
}
