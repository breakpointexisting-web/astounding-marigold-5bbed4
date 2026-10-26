// =============================================================================
// POST /api/sinistres/[id]/documents/confirm — ÉTAPE 3/3 du téléversement
//
// Le navigateur vient de déposer le fichier dans le bucket. Rien n'est tenu
// pour acquis : le serveur re-télécharge l'objet et le valide lui-même.
//
// Ordre des contrôles (chacun peut annuler l'opération) :
//   1. session + permission DÉDIÉE aux pièces ;
//   2. jeton signé : chemin, utilisateur, agence, sinistre et type doivent
//      correspondre EXACTEMENT à ce qui a été attribué à l'étape 1 ;
//   3. l'objet existe réellement dans le bucket ;
//   4. son type RÉEL (magic bytes) est autorisé — le type déclaré par le
//      navigateur n'est jamais cru ;
//   5. sa taille réelle respecte la limite ;
//   6. aucun doublon exact (SHA-256) dans le même dossier.
//
// À la moindre erreur, l'objet est SUPPRIMÉ du bucket avant toute écriture
// en base : jamais de ligne sans fichier, jamais de fichier non validé.
// =============================================================================

import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { logAction } from "@/lib/audit";
import {
  MAX_FICHIER_MO,
  MAX_FICHIER_OCTETS,
  canSinistreDocument,
  documentAuditDetails,
  estTypeDocumentValide,
  estVuePhotoValide,
  isValidSinistreStoragePath,
  libelleTypeDocument,
  typeAccepteVue,
} from "@/lib/sinistres/documents";
import {
  SINISTRE_DOCUMENT_SELECT,
  mesurerImage,
  sinistreBucket,
  toSafeDocument,
} from "@/lib/sinistres/documents-server";
import { verifySinistreUploadToken } from "@/lib/sinistres/upload-token";
import { detectRealFileType } from "@/lib/storage/file-type";

export const runtime = "nodejs";

/** Nom affiché : on conserve le nom d'origine, mais assaini et borné. */
function assainirNom(valeur: unknown): string {
  if (typeof valeur !== "string") return "piece";
  const base = valeur.split(/[\\/]/).pop() || "piece";
  const propre = base.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 120);
  return propre || "piece";
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canSinistreDocument(guard.user.role, "televerser")) {
    return NextResponse.json(
      { error: "Votre rôle ne permet pas d'ajouter des pièces au dossier." },
      { status: 403 }
    );
  }
  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
  }

  const sinistre = await db.sinistre.findFirst({
    where: { id, agencyId: guard.user.agency },
    select: { id: true, reference: true },
  });
  if (!sinistre) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });

  const path = typeof body.path === "string" ? body.path : "";
  const type = typeof body.type === "string" ? body.type : "";
  const vueBrute = typeof body.vue === "string" && body.vue ? body.vue : null;
  const vue = vueBrute && typeAccepteVue(type) ? vueBrute : null;

  if (!estTypeDocumentValide(type)) {
    return NextResponse.json({ error: "Type de pièce inconnu." }, { status: 400 });
  }
  if (vueBrute && !estVuePhotoValide(vueBrute)) {
    return NextResponse.json({ error: "Vue de photo inconnue." }, { status: 400 });
  }
  // Contrôle défensif avant tout appel au stockage : le chemin doit viser
  // l'agence de l'appelant (anti-traversée, anti-accès croisé).
  if (!isValidSinistreStoragePath(path, guard.user.agency)) {
    return NextResponse.json({ error: "Chemin de stockage invalide." }, { status: 400 });
  }

  // --- Jeton : le chemin a-t-il bien été attribué à CET utilisateur ? ------
  const jeton = verifySinistreUploadToken(
    typeof body.token === "string" ? body.token : null,
    {
      path,
      userId: guard.user.id,
      scope: { agencyId: guard.user.agency, sinistreId: sinistre.id, type, vue },
    }
  );
  if (!jeton) {
    return NextResponse.json(
      { error: "Jeton de téléversement invalide ou expiré. Recommencez l'envoi." },
      { status: 400 }
    );
  }

  /** Nettoyage : l'objet ne doit jamais survivre à un refus. */
  const abandonner = async (message: string, status: number) => {
    await sinistreBucket.deleteObject(path);
    return NextResponse.json({ error: message }, { status });
  };

  // --- Le fichier déposé est-il bien celui qu'on attend ? ------------------
  let bytes: Uint8Array | null;
  try {
    bytes = await sinistreBucket.downloadObject(path);
  } catch (error) {
    console.error("[sinistres] relecture de l'objet", error);
    return NextResponse.json({ error: "Vérification du fichier impossible." }, { status: 502 });
  }
  if (!bytes || bytes.length === 0) {
    return NextResponse.json(
      { error: "Fichier introuvable dans le stockage. Recommencez l'envoi." },
      { status: 400 }
    );
  }

  if (bytes.length > MAX_FICHIER_OCTETS) {
    return abandonner(`Fichier trop volumineux (maximum ${MAX_FICHIER_MO} Mo).`, 413);
  }

  // Type RÉEL par les premiers octets : un .pdf renommé est rejeté ici.
  const reel = detectRealFileType(bytes);
  if (!reel) {
    return abandonner(
      "Contenu de fichier non autorisé. Formats acceptés : PDF, JPEG, PNG, WebP.",
      415
    );
  }
  // L'extension du chemin doit correspondre au contenu réel.
  if (!path.endsWith(`.${reel.ext}`)) {
    return abandonner("Le contenu du fichier ne correspond pas au format annoncé.", 415);
  }

  const sha256 = createHash("sha256").update(bytes).digest("hex");

  // Doublon exact dans le même dossier : inutile de conserver deux copies.
  const doublon = await db.sinistreDocument.findFirst({
    where: { sinistreId: sinistre.id, sha256 },
    select: { id: true },
  });
  if (doublon) {
    return abandonner("Cette pièce est déjà présente dans le dossier (contenu identique).", 409);
  }

  const { largeur, hauteur } = await mesurerImage(bytes, reel.mime);

  const tailleOrigineBrute = Number(body.tailleOrigine);
  const tailleOrigine =
    Number.isFinite(tailleOrigineBrute) && tailleOrigineBrute > bytes.length
      ? Math.round(tailleOrigineBrute)
      : null;

  // --- Écriture -------------------------------------------------------------
  try {
    const cree = await db.$transaction(async (tx: any) => {
      const doc = await tx.sinistreDocument.create({
        data: {
          agencyId: guard.user.agency,
          sinistreId: sinistre.id,
          typeDocument: type,
          vuePhoto: vue,
          nomFichier: assainirNom(body.nomFichier),
          storagePath: path,
          // Le type enregistré est le type RÉEL, pas celui annoncé.
          mimeType: reel.mime,
          tailleOctets: bytes!.length,
          tailleOriginaleOctets: tailleOrigine,
          largeurPx: largeur,
          hauteurPx: hauteur,
          sha256,
          uploadedBy: guard.user.id,
        },
        select: SINISTRE_DOCUMENT_SELECT,
      });

      await tx.sinistreHistorique.create({
        data: {
          agencyId: guard.user.agency,
          sinistreId: sinistre.id,
          action: "document_ajoute",
          // Le type de pièce, jamais le nom du fichier.
          commentaire: `Pièce ajoutée : ${libelleTypeDocument(type, "fr")}.`,
          actorId: guard.user.id,
        },
      });

      return doc;
    });

    // Journal d'audit : identifiants et type de pièce uniquement.
    await logAction({
      action: "create",
      entity: "sinistre_document",
      entityId: cree.id,
      entityLabel: libelleTypeDocument(type, "fr"),
      details: documentAuditDetails("ajoute", {
        id: cree.id,
        sinistreId: sinistre.id,
        type,
        vue,
        tailleOctets: bytes.length,
      }),
    });

    return NextResponse.json({ document: toSafeDocument(cree) }, { status: 201 });
  } catch (error) {
    console.error("[sinistres] enregistrement de la pièce", error);
    // La ligne n'a pas pu être créée : l'objet ne doit pas rester orphelin.
    await sinistreBucket.deleteObject(path);
    return NextResponse.json({ error: "Enregistrement de la pièce impossible." }, { status: 500 });
  }
}
