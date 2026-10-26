// =============================================================================
// GET  /api/sinistres/[id]/documents — pièces du dossier + check-list
// POST /api/sinistres/[id]/documents — ÉTAPE 1/3 du téléversement
//
// Le téléversement suit le schéma DIRECT-VERS-BUCKET déjà éprouvé par le
// module Tasrih, en trois temps :
//   1. POST ici            → le serveur attribue un chemin UUID et renvoie
//                            une URL de téléversement signée + un jeton ;
//   2. PUT navigateur      → le fichier part DIRECTEMENT vers le bucket,
//                            sans traverser de fonction Vercel (sa limite de
//                            4,5 Mo de corps n'est donc jamais atteinte) ;
//   3. POST .../confirm    → le serveur re-télécharge l'objet, vérifie son
//                            type RÉEL et sa taille, puis crée la ligne.
//
// Tant que l'étape 3 n'a pas eu lieu, aucune ligne n'existe en base : un
// téléversement abandonné ne laisse qu'un objet orphelin dans le bucket.
// =============================================================================

import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { canAccess } from "@/lib/permissions";
import {
  MAX_FICHIER_MO,
  MAX_FICHIER_OCTETS,
  buildSinistreStoragePath,
  canSinistreDocument,
  estTypeDocumentValide,
  estVuePhotoValide,
  evaluerDossier,
  typeAccepteVue,
} from "@/lib/sinistres/documents";
import {
  SINISTRE_DOCUMENT_SELECT,
  sinistreBucket,
  toSafeDocument,
} from "@/lib/sinistres/documents-server";
import { signSinistreUploadToken } from "@/lib/sinistres/upload-token";
import { storageConfigured } from "@/lib/storage/bucket";

export const runtime = "nodejs";

/** Extensions autorisées, dérivées du type MIME annoncé (indicatif). */
const EXT_PAR_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Charge le sinistre en vérifiant le cloisonnement par agence. */
async function chargerSinistre(id: string, agency: string) {
  return db.sinistre.findFirst({
    where: { id, agencyId: agency },
    select: {
      id: true,
      reference: true,
      type: true,
      declarationCirconstances: true,
      parties: { select: { id: true, typePartie: true } },
    },
  });
}

/** Contexte de la check-list, reconstruit depuis le dossier. */
function contexteDe(sinistre: {
  type: string;
  declarationCirconstances: unknown;
  parties: { typePartie: string }[];
}) {
  const c = (sinistre.declarationCirconstances || {}) as Record<string, unknown>;
  return {
    type: sinistre.type,
    blesses: c.blesses === true,
    pvPolice: c.pvPolice === true,
    constatAmiable: c.constatAmiable === true,
    avecTiers: sinistre.parties.some((p) => p.typePartie === "tiers"),
  };
}

// ----------------------------------------------------------------------------
// GET — liste des pièces + état du dossier
// ----------------------------------------------------------------------------
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canAccess(guard.user.role, "sinistres")) {
    return NextResponse.json({ error: "Action non autorisée pour votre rôle." }, { status: 403 });
  }
  const { id } = await params;

  const sinistre = await chargerSinistre(id, guard.user.agency);
  if (!sinistre) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });

  const rows = await db.sinistreDocument.findMany({
    where: { sinistreId: sinistre.id, agencyId: guard.user.agency },
    select: SINISTRE_DOCUMENT_SELECT,
    orderBy: [{ typeDocument: "asc" }, { createdAt: "asc" }],
  });
  const documents = rows.map(toSafeDocument);

  const contexte = contexteDe(sinistre);
  // Les pièces « saisie » sont satisfaites par les données du dossier.
  const saisies = { coordonnees_tiers: contexte.avecTiers && sinistre.parties.length > 0 };

  return NextResponse.json({
    documents,
    dossier: evaluerDossier(contexte, documents, saisies),
    contexte,
    stockageConfigure: storageConfigured(),
    maxFichierMo: MAX_FICHIER_MO,
    permissions: {
      televerser: canSinistreDocument(guard.user.role, "televerser"),
      supprimer: canSinistreDocument(guard.user.role, "supprimer"),
    },
  });
}

// ----------------------------------------------------------------------------
// POST — étape 1/3 : attribution du chemin et de l'URL signée
// ----------------------------------------------------------------------------
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  // Permission DÉDIÉE aux pièces : accéder au dossier ne suffit pas.
  if (!canSinistreDocument(guard.user.role, "televerser")) {
    return NextResponse.json(
      { error: "Votre rôle ne permet pas d'ajouter des pièces au dossier." },
      { status: 403 }
    );
  }
  const { id } = await params;

  if (!storageConfigured()) {
    return NextResponse.json(
      {
        error:
          "Stockage des documents non configuré : définissez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY.",
      },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const sinistre = await chargerSinistre(id, guard.user.agency);
  if (!sinistre) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });

  // --- Validation des métadonnées annoncées --------------------------------
  const type = typeof body.type === "string" ? body.type : "";
  if (!estTypeDocumentValide(type)) {
    return NextResponse.json({ error: "Type de pièce inconnu." }, { status: 400 });
  }

  const vueBrute = typeof body.vue === "string" && body.vue ? body.vue : null;
  if (vueBrute && !estVuePhotoValide(vueBrute)) {
    return NextResponse.json({ error: "Vue de photo inconnue." }, { status: 400 });
  }
  // Une vue n'a de sens que pour une photo de dégâts.
  const vue = vueBrute && typeAccepteVue(type) ? vueBrute : null;

  // Le type MIME déclaré ne sert QU'À choisir l'extension du chemin : le
  // type réel est redétecté par les magic bytes à la confirmation.
  const mimeDeclare = typeof body.mimeType === "string" ? body.mimeType : "";
  const ext = EXT_PAR_MIME[mimeDeclare];
  if (!ext) {
    return NextResponse.json(
      { error: "Format non accepté. Formats autorisés : PDF, JPEG, PNG, WebP." },
      { status: 400 }
    );
  }

  const tailleAnnoncee = Number(body.taille);
  if (!Number.isFinite(tailleAnnoncee) || tailleAnnoncee <= 0) {
    return NextResponse.json({ error: "Taille de fichier invalide." }, { status: 400 });
  }
  if (tailleAnnoncee > MAX_FICHIER_OCTETS) {
    return NextResponse.json(
      { error: `Fichier trop volumineux (maximum ${MAX_FICHIER_MO} Mo).` },
      { status: 413 }
    );
  }

  // --- Chemin d'objet -------------------------------------------------------
  // Nom de fichier = UUID aléatoire. Ni le nom d'origine (qui contient
  // souvent un nom de personne), ni la référence du sinistre, ni une
  // immatriculation n'apparaissent dans le chemin.
  const path = buildSinistreStoragePath(guard.user.agency, sinistre.id, randomUUID(), ext);
  if (!path) {
    return NextResponse.json({ error: "Chemin de stockage invalide." }, { status: 400 });
  }

  try {
    const upload = await sinistreBucket.createUploadSignedUrl(path, 300);
    const token = signSinistreUploadToken({
      path,
      userId: guard.user.id,
      scope: { agencyId: guard.user.agency, sinistreId: sinistre.id, type, vue },
    });

    return NextResponse.json({
      upload: { url: upload.url, path },
      token,
      expiresAt: new Date(Date.now() + 300 * 1000).toISOString(),
      maxFichierMo: MAX_FICHIER_MO,
    });
  } catch (error) {
    console.error("[sinistres] URL de téléversement", error);
    return NextResponse.json(
      { error: "Préparation du téléversement impossible." },
      { status: 502 }
    );
  }
}
