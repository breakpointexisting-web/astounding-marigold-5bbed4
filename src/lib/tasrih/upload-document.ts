import type { TasrihDocumentKind, TasrihIdentityType } from "./documents";

export interface TasrihDocumentScope {
  infractionId?: string;
  preDeclarationId?: string;
  reservationId?: string;
  clientId?: string;
}

export async function uploadTasrihDocument(file: File, options: {
  scope: TasrihDocumentScope;
  kind: TasrihDocumentKind;
  identityType?: TasrihIdentityType | null;
  replacesId?: string | null;
}) {
  const metadata = {
    ...options.scope, kind: options.kind, identityType: options.identityType || null,
    replacesId: options.replacesId || null, originalName: file.name,
  };
  const post = (path: string, body: object) => fetch(path, {
    method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const initiation = await post("/api/tasrih/documents", { ...metadata, sizeBytes: file.size, mimeType: file.type || null });
  const upload = await initiation.json();
  if (!initiation.ok) return { ok: false as const, step: "initiate" as const, error: upload?.error as string | undefined };
  const put = await fetch(upload.upload.url, {
    method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file,
  });
  if (!put.ok) return { ok: false as const, step: "storage" as const };
  const confirmation = await post("/api/tasrih/documents/confirm", { ...metadata, token: upload.token, path: upload.upload.path });
  const result = await confirmation.json();
  if (!confirmation.ok) return { ok: false as const, step: "confirm" as const, error: result?.error as string | undefined };
  return { ok: true as const, version: result.document.version as number };
}
