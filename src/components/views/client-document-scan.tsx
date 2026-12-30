"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { ClientScanKind } from "@/lib/tasrih/client-document-ocr";
import type { ClientPhotoPair, ClientPhotoSide } from "@/lib/tasrih/client-photo-attachment";

function PhotoPreview({ file, label, turns }: { file: File; label: string; turns: number }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current;
    if (!element) return;
    const url = URL.createObjectURL(file);
    element.src = url;
    return () => {
      element.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [file]);
  return <img ref={image} alt={label} className="h-24 w-24 object-contain" style={{ transform: `rotate(${turns * 90}deg)` }} />;
}

export function ClientDocumentScan({ kind, file, photos, twoSided, disabled, ar, onPick, onRemove, vision } : {
  kind: ClientScanKind;
  file?: File;
  photos?: ClientPhotoPair;
  twoSided: boolean;
  disabled: boolean;
  vision?: { turns: Partial<Record<ClientPhotoSide, number>>; onRotate: (side: ClientPhotoSide) => void; onRead: () => void; read: boolean };

  ar: boolean;
  onPick: (file: File, pickAgain: () => void, side?: ClientPhotoSide) => void;
  onRemove: (side?: ClientPhotoSide) => void;
}) {
  const importInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const identity = kind === "PIECE_IDENTITE";
  const label = identity ? (ar ? "البطاقة الوطنية" : "Carte nationale (CNIE)") : (ar ? "رخصة السياقة" : "Permis de conduire");
  const backInput = useRef<HTMLInputElement>(null);
  const photoMode = twoSided || Boolean(photos?.front || photos?.back);
  const pick = (event: React.ChangeEvent<HTMLInputElement>, side?: ClientPhotoSide) => {
    const input = event.currentTarget;
    if (input.files?.[0]) onPick(input.files[0], () => input.click(), side);
    input.value = "";
  };
  const imageTypes = "image/jpeg,image/png,image/webp";
  return <div className="min-w-0 space-y-2">
    <p className="text-sm font-medium">{label}</p>
    <div className="flex flex-wrap gap-2">
      <input ref={cameraInput} type="file" accept={imageTypes} capture="environment" hidden disabled={disabled || photoMode && !!file}
        onChange={event => pick(event, photoMode ? "front" : undefined)} />
      {photoMode && <input ref={backInput} type="file" accept={imageTypes} capture="environment" hidden disabled={disabled || !!file}
        onChange={event => pick(event, "back")} />}
      <input ref={importInput} type="file" accept={`${imageTypes},application/pdf`} hidden disabled={disabled || !!(photos?.front || photos?.back)} onChange={event => pick(event)} />
      {(!vision || !photos?.front) && <Button type="button" variant="outline" className="min-h-11" disabled={disabled || photoMode && !!file}
        aria-label={`${photoMode ? (ar ? "تصوير الوجه الأمامي" : "Photographier le recto") : (ar ? "التقاط صورة" : "Photographier")} : ${label}`} onClick={() => cameraInput.current?.click()}>
        {photoMode ? (ar ? "تصوير الوجه الأمامي" : "Photographier le recto") : (ar ? "التقاط صورة" : "Photographier")}
      </Button>}
      {photoMode && (!vision || Boolean(photos?.front && !photos.back)) && <Button type="button" variant="outline" className="min-h-11" disabled={disabled || !!file}
        aria-label={`${ar ? "تصوير الوجه الخلفي" : "Photographier le verso"} : ${label}`} onClick={() => backInput.current?.click()}>
        {ar ? "تصوير الوجه الخلفي" : "Photographier le verso"}
      </Button>}
      <Button type="button" variant="outline" className="min-h-11" disabled={disabled || !!(photos?.front || photos?.back)}
        aria-label={`${ar ? "استيراد" : "Importer"} : ${label}`} onClick={() => importInput.current?.click()}>
        {ar ? "استيراد" : "Importer"}
      </Button>
    </div>
    {file && <div className="flex flex-wrap items-center gap-2 text-sm">
      <bdi className="min-w-0 break-all">{file.name}</bdi>
      <Button type="button" variant="ghost" disabled={disabled} aria-label={`${ar ? "إزالة" : "Retirer"} : ${label}`} onClick={() => onRemove()}>
        {ar ? "إزالة" : "Retirer"}
      </Button>
    </div>}
    {(["front", "back"] as const).map(side => {
      const photo = photos?.[side];
      if (!photo) return null;
      const face = side === "front" ? (ar ? "الوجه الأمامي" : "Recto") : (ar ? "الوجه الخلفي" : "Verso");
      return <div className="flex flex-wrap items-center gap-2 text-sm" key={side}>
        {vision ? <>
          <PhotoPreview file={photo} label={face} turns={vision.turns[side] ?? 0} />
          <Button type="button" variant="outline" disabled={disabled}
            aria-label={`${ar ? "إعادة التصوير" : "Reprendre"} : ${label}, ${face}`}
            onClick={() => (side === "front" ? cameraInput : backInput).current?.click()}>
            {ar ? "إعادة التصوير" : "Reprendre"}
          </Button>
          <Button type="button" variant="ghost" disabled={disabled}
            aria-label={`${ar ? "تدوير" : "Tourner"} : ${label}, ${face}`} onClick={() => vision.onRotate(side)}>
            {ar ? "تدوير" : "Tourner"}
          </Button>
        </> : <><span>{face} :</span><bdi className="min-w-0 break-all">{photo.name}</bdi></>}
        <Button type="button" variant="ghost" disabled={disabled}
          aria-label={`${ar ? "إزالة" : "Retirer"} : ${label}, ${face}`} onClick={() => onRemove(side)}>
          {ar ? "إزالة" : "Retirer"}
        </Button>
      </div>;
    })}
    {vision && (file || photos?.front && photos.back) && !vision.read && <Button type="button" variant="outline" className="min-h-11" disabled={disabled} onClick={vision.onRead}>
      {file ? (ar ? "قراءة الوثيقة" : "Lire le document") : (ar ? "قراءة الوجهين" : "Lire les deux faces")}
    </Button>}
    {photos?.front && !photos.back && <p className="text-sm">{ar ? "صوّر الوجه الخلفي لإرفاق الوجهين." : "Photographiez le verso pour joindre les deux faces."}</p>}
    {photos?.back && !photos.front && <p className="text-sm">{ar ? "صوّر الوجه الأمامي لإرفاق الوجهين." : "Photographiez le recto pour joindre les deux faces."}</p>}
  </div>;
}
