"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "./i18n-provider";

export function SignaturePad({
  onChange,
  placeholder,
}: {
  onChange: (data: string | null) => void;
  placeholder: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const strokeExists = useRef(false);
  const [hasSigned, setHasSigned] = useState(false);
  const { locale } = useI18n();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const context = canvas.getContext("2d");
      if (!context) return;
      const previous =
        canvas.width && canvas.height && strokeExists.current
          ? canvas.toDataURL("image/png")
          : null;
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.lineWidth = 2;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.strokeStyle = "#242522";
      if (previous) {
        const image = new Image();
        image.onload = () =>
          context.drawImage(image, 0, 0, rect.width, rect.height);
        image.src = previous;
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const context = event.currentTarget.getContext("2d");
    const p = point(event);
    context?.beginPath();
    context?.moveTo(p.x, p.y);
  }
  function draw(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    event.preventDefault();
    const context = event.currentTarget.getContext("2d");
    const p = point(event);
    context?.lineTo(p.x, p.y);
    context?.stroke();
    strokeExists.current = true;
    setHasSigned(true);
  }
  function stop(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    drawing.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (strokeExists.current)
      onChange(event.currentTarget.toDataURL("image/png"));
  }
  function clear() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    strokeExists.current = false;
    setHasSigned(false);
    onChange(null);
  }
  return (
    <div>
      <div className="relative border border-input bg-card">
        <canvas
          ref={canvasRef}
          className="block h-44 w-full touch-none cursor-crosshair"
          onPointerDown={start}
          onPointerMove={draw}
          onPointerUp={stop}
          onPointerCancel={stop}
          role="img"
          aria-label={placeholder}
          aria-describedby="signature-help"
        >
          {placeholder}
        </canvas>
        {!hasSigned && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-5 text-center text-xs text-muted-foreground">
            {placeholder}
          </p>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-4">
        <p role="status" className="text-xs text-muted-foreground">
          {hasSigned
            ? locale === "fr"
              ? "Signature prête à être envoyée"
              : "التوقيع جاهز للإرسال"
            : locale === "fr"
              ? "Aucune signature"
              : "لا يوجد توقيع"}
        </p>
        <Button variant="ghost" size="sm" onClick={clear} disabled={!hasSigned}>
          <Eraser aria-hidden="true" />
          {locale === "fr" ? "Effacer" : "مسح"}
        </Button>
      </div>
      <p id="signature-help" className="form-help mt-3">
        {locale === "fr"
          ? "Vous ne pouvez pas dessiner votre signature ? "
          : "لا تستطيع رسم توقيعك؟ "}
        <Link href="/contact" className="underline underline-offset-4">
          {locale === "fr" ? "Contactez notre équipe." : "تواصل مع فريقنا."}
        </Link>
      </p>
    </div>
  );
}
