// =============================================================================
// GET /api/sinistres/[id]/constat — charge le constat amiable
// PUT /api/sinistres/[id]/constat — enregistre le constat amiable
//
// Le constat est écrit et lu EN BLOC (une colonne jsonb) : c'est un imprimé,
// figé par l'usage, jamais interrogé champ par champ.
//
// Le serveur NORMALISE intégralement la structure reçue : aucune clé
// inconnue, aucune circonstance hors nomenclature et aucune image d'un
// format inattendu ne doit pouvoir entrer dans la colonne jsonb.
// =============================================================================

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/api-auth";
import { canAccess, canModify } from "@/lib/permissions";
import {
  CONSTAT_VIDE,
  PARTIE_VIDE,
  constatComplet,
  estCirconstanceValide,
  validerConstat,
  type DonneesConstat,
  type PartieConstat,
  type TemoinConstat,
} from "@/lib/sinistres/constat";

export const runtime = "nodejs";

/** Taille maximale d'une image embarquée (croquis ou signature), en base64. */
const MAX_IMAGE_BASE64 = 900 * 1024; // ~675 Ko d'image réelle

function texte(valeur: unknown, max = 200): string {
  if (typeof valeur !== "string") return "";
  return valeur.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max);
}

/**
 * Une image n'est acceptée que sous forme de data URL PNG ou JPEG, bornée
 * en taille : la colonne jsonb ne doit jamais devenir un dépotoir, et une
 * chaîne arbitraire finirait dans `doc.image()` à la génération du PDF.
 */
function imageDataUrl(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(valeur)) return null;
  if (valeur.length > MAX_IMAGE_BASE64) return null;
  return valeur;
}

function normaliserPartie(brut: unknown): PartieConstat {
  const p = (brut || {}) as Record<string, unknown>;
  const circonstances = Array.isArray(p.circonstances)
    ? Array.from(new Set(p.circonstances.filter(estCirconstanceValide)))
    : [];
  return {
    ...PARTIE_VIDE,
    assureNom: texte(p.assureNom, 120),
    assurePrenom: texte(p.assurePrenom, 120),
    assureAdresse: texte(p.assureAdresse, 240),
    assureTelephone: texte(p.assureTelephone, 40),
    assureEmail: texte(p.assureEmail, 160),
    vehiculeMarque: texte(p.vehiculeMarque, 80),
    vehiculeType: texte(p.vehiculeType, 80),
    vehiculeImmatriculation: texte(p.vehiculeImmatriculation, 40),
    vehiculePays: texte(p.vehiculePays, 60) || "Maroc",
    assuranceCompagnie: texte(p.assuranceCompagnie, 120),
    assuranceNumeroPolice: texte(p.assuranceNumeroPolice, 80),
    assuranceAgence: texte(p.assuranceAgence, 120),
    assuranceAttestationDu: texte(p.assuranceAttestationDu, 40),
    assuranceAttestationAu: texte(p.assuranceAttestationAu, 40),
    conducteurNom: texte(p.conducteurNom, 120),
    conducteurPrenom: texte(p.conducteurPrenom, 120),
    conducteurAdresse: texte(p.conducteurAdresse, 240),
    conducteurCin: texte(p.conducteurCin, 40),
    conducteurPermisNumero: texte(p.conducteurPermisNumero, 60),
    conducteurPermisCategorie: texte(p.conducteurPermisCategorie, 20),
    conducteurPermisDelivreLe: texte(p.conducteurPermisDelivreLe, 40),
    pointChoc: texte(p.pointChoc, 160),
    degatsApparents: texte(p.degatsApparents, 600),
    circonstances,
    observations: texte(p.observations, 600),
    signature: imageDataUrl(p.signature),
  };
}

function normaliserConstat(brut: unknown): DonneesConstat {
  const d = (brut || {}) as Record<string, unknown>;
  const temoins: TemoinConstat[] = Array.isArray(d.temoins)
    ? d.temoins.slice(0, 3).map((t) => {
        const x = (t || {}) as Record<string, unknown>;
        return {
          nom: texte(x.nom, 120),
          adresse: texte(x.adresse, 240),
          telephone: texte(x.telephone, 40),
        };
      })
    : [];
  return {
    ...CONSTAT_VIDE,
    date: texte(d.date, 20),
    heure: texte(d.heure, 10),
    lieuVille: texte(d.lieuVille, 120),
    lieuAdresse: texte(d.lieuAdresse, 240),
    lieuPays: texte(d.lieuPays, 60) || "Maroc",
    blesses: d.blesses === true,
    degatsAutres: d.degatsAutres === true,
    degatsAutresDetail: texte(d.degatsAutresDetail, 400),
    temoins: temoins.filter((t) => t.nom || t.telephone),
    croquis: imageDataUrl(d.croquis),
    A: normaliserPartie(d.A),
    B: normaliserPartie(d.B),
  };
}

// ----------------------------------------------------------------------------
// GET
// ----------------------------------------------------------------------------
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canAccess(guard.user.role, "sinistres")) {
    return NextResponse.json({ error: "Action non autorisée pour votre rôle." }, { status: 403 });
  }
  const { id } = await params;

  const sinistre = await db.sinistre.findFirst({
    where: { id, agencyId: guard.user.agency },
    select: { id: true, constatAmiableData: true, constatSigneLe: true },
  });
  if (!sinistre) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });

  const constat = sinistre.constatAmiableData ? normaliserConstat(sinistre.constatAmiableData) : null;
  return NextResponse.json({
    constat,
    signeLe: sinistre.constatSigneLe,
    complet: constat ? constatComplet(constat) : false,
    problemes: constat ? validerConstat(constat) : [],
  });
}

// ----------------------------------------------------------------------------
// PUT
// ----------------------------------------------------------------------------
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser(req);
  if (!guard.ok) return guard.response;
  if (!canModify(guard.user.role, "sinistres")) {
    return NextResponse.json({ error: "Action non autorisée pour votre rôle." }, { status: 403 });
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
    select: { id: true, constatSigneLe: true },
  });
  if (!sinistre) return NextResponse.json({ error: "Sinistre introuvable" }, { status: 404 });

  const constat = normaliserConstat(body.constat);
  const problemes = validerConstat(constat);
  const complet = problemes.every((p) => !p.bloquant);

  // Les deux conducteurs ont signé : on horodate (une seule fois, la date de
  // la première signature complète fait foi pour l'assureur).
  const deuxSignatures = Boolean(constat.A.signature && constat.B.signature);
  const signeLe = deuxSignatures ? sinistre.constatSigneLe ?? new Date() : null;

  try {
    await db.$transaction(async (tx: any) => {
      await tx.sinistre.update({
        where: { id: sinistre.id },
        data: {
          constatAmiableData: constat as any,
          constatSigneLe: signeLe,
          // Le booléen hérité de la phase 1 (« un constat existe-t-il ? »)
          // alimente la check-list des pièces : un constat numérique signé
          // doit le cocher, sans jamais le décocher (un constat papier a pu
          // être établi en parallèle).
          ...(deuxSignatures ? { constatAmiable: true } : {}),
          updatedAt: new Date(),
        },
      });

      // On ne trace l'historique qu'au moment où le constat devient signé
      // des deux côtés : un enregistrement de brouillon n'est pas un événement.
      if (deuxSignatures && !sinistre.constatSigneLe) {
        await tx.sinistreHistorique.create({
          data: {
            agencyId: guard.user.agency,
            sinistreId: sinistre.id,
            action: "constat_signe",
            commentaire: "Constat amiable numérique signé par les deux conducteurs.",
            actorId: guard.user.id,
          },
        });
      }
    });

    return NextResponse.json({ constat, complet, problemes, signeLe });
  } catch (error) {
    console.error("[sinistres] enregistrement du constat", error);
    return NextResponse.json({ error: "Enregistrement du constat impossible." }, { status: 500 });
  }
}
