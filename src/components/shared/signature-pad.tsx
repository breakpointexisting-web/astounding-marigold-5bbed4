"use client";

import { useRef, useState, useEffect, useCallback } from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";

// Couleurs FIXES, indépendantes du thème (light/dark) du site :
// le pad est TOUJOURS blanc et l'encre TOUJOURS foncée, pour que la signature
// reste lisible une fois intégrée sur le PDF (qui a un fond blanc).
const INK_COLOR = "#1f2937";
const PAD_BACKGROUND = "#ffffff";

interface SignaturePadProps {
  onChange: (data: string | null) => void;
  initialSignature?: string | null;
}

export function SignaturePad({ onChange, initialSignature }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSigned, setHasSigned] = useState(!!initialSignature);

  // Prépare le canvas : taille hi-DPI, encre foncée, et fond blanc OPAQUE.
  // Le fond blanc est peint sur le canvas lui-même (et pas seulement via CSS),
  // donc il est conservé dans le PNG exporté -> signature visible sur le PDF.
  const setupCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const ratio = window.devicePixelRatio || 1;
    const w = canvas.offsetWidth;
    const h = canvas.offsetHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK_COLOR;
    ctx.fillStyle = PAD_BACKGROUND;

    ctx.fillRect(0, 0, w, h);
    return ctx;
  }, []);

  useEffect(() => {
    const ctx = setupCanvas();
    if (!ctx) return;

    // Si signature initiale, l'afficher (par-dessus le fond blanc)
    if (initialSignature) {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx2 = canvas.getContext("2d");
        if (!ctx2) return;
        ctx2.drawImage(img, 0, 0, canvas.offsetWidth, canvas.offsetHeight);
      };
      img.src = initialSignature;
    }
  }, [initialSignature, setupCanvas]);

  const getPos = useCallback((e: React.PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }, []);

  const startDrawing = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsDrawing(true);
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e: React.PointerEvent) => {
    if (!isDrawing) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    if (!hasSigned) setHasSigned(true);
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (canvasRef.current) {
      // Le PNG exporté contient le fond blanc + l'encre foncée
      onChange(canvasRef.current.toDataURL("image/png"));
      setHasSigned(true);
    }
  };

  const clear = () => {
    // Repart d'un canvas blanc (réinitialise taille, encre et fond)
    const ctx = setupCanvas();
    if (!ctx) return;
    setHasSigned(false);
    onChange(null);
  };

  return (
    <div>
      <div className="relative rounded-lg border-2 border-border bg-white">
        <canvas
          ref={canvasRef}
          className="h-32 w-full touch-none cursor-crosshair bg-white"
          onPointerDown={startDrawing}
          onPointerMove={draw}
          onPointerUp={stopDrawing}
          onPointerLeave={stopDrawing}
        />
        {!hasSigned && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            ✍️ Signez ici avec la souris ou le doigt
          </p>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <p className="text-[11px] text-muted-foreground">
          {hasSigned ? "✓ Signature enregistrée" : "Aucune signature"}
        </p>
        <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={clear}>
          <Eraser className="h-3.5 w-3.5" /> Effacer
        </Button>
      </div>
    </div>
  );
}
