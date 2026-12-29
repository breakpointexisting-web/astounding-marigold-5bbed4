"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import type { ClientScanKind } from "@/lib/tasrih/client-document-ocr";

export function ClientDocumentScan({ kind, file, disabled, ar, onPick, onRemove }: {
  kind: ClientScanKind;
  file?: File;
  disabled: boolean;
  ar: boolean;
  onPick: (file: File, pickAgain: () => void) => void;
  onRemove: () => void;
}) {
  const importInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const identity = kind === "PIECE_IDENTITE";
  const label = identity ? (ar ? "البطاقة الوطنية" : "Carte nationale (CNIE)") : (ar ? "رخصة السياقة" : "Permis de conduire");
  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (input.files?.[0]) onPick(input.files[0], () => input.click());
    input.value = "";
  };
  const imageTypes = "image/jpeg,image/png,image/webp";
  return <div className="min-w-0 space-y-2">
    <p className="text-sm font-medium">{label}</p>
    <div className="flex flex-wrap gap-2">
      <input ref={cameraInput} type="file" accept={imageTypes} capture="environment" hidden onChange={pick} />
      <input ref={importInput} type="file" accept={`${imageTypes},application/pdf`} hidden onChange={pick} />
      <Button type="button" variant="outline" className="min-h-11" disabled={disabled}
        aria-label={`${ar ? "التقاط صورة" : "Photographier"} : ${label}`} onClick={() => cameraInput.current?.click()}>
        {ar ? "التقاط صورة" : "Photographier"}
      </Button>
      <Button type="button" variant="outline" className="min-h-11" disabled={disabled}
        aria-label={`${ar ? "استيراد" : "Importer"} : ${label}`} onClick={() => importInput.current?.click()}>
        {ar ? "استيراد" : "Importer"}
      </Button>
    </div>
    {file && <div className="flex flex-wrap items-center gap-2 text-sm">
      <bdi className="min-w-0 break-all">{file.name}</bdi>
      <Button type="button" variant="ghost" disabled={disabled} aria-label={`${ar ? "إزالة" : "Retirer"} : ${label}`} onClick={onRemove}>
        {ar ? "إزالة" : "Retirer"}
      </Button>
    </div>}
  </div>;
}
