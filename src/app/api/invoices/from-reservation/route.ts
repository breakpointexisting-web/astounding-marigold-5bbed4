import { NextRequest, NextResponse } from "next/server";
import type { Invoice } from "@prisma/client";
import { requireUser } from "@/lib/api-auth";
import { canModify } from "@/lib/permissions";
import { db } from "@/lib/db";

// POST /api/invoices/from-reservation — Génère une facture depuis une réservation
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (!auth.ok) return auth.response;
  if (!canModify(auth.user.role, "invoices")) return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  const body = await req.json().catch(() => null);
  const reservationId = body?.reservationId;
  if (typeof reservationId !== "string" || !reservationId.trim()) return NextResponse.json({ error: "Réservation requise." }, { status: 400 });

  const reservation = await db.reservation.findUnique({
    where: { id: reservationId },
    include: {
      vehicle: { include: { category: true } },
      client: true,
    },
  });

  if (!reservation) {
    return NextResponse.json({ error: "Réservation introuvable" }, { status: 404 });
  }

  // Vérifier s'il existe déjà une facture pour cette réservation
  const existing = await db.invoice.findFirst({
    where: { reservationId },
  });
  if (existing) {
    return NextResponse.json(existing, { status: 200 });
  }

  // ---------------------------------------------------------------------
  // Lignes de facturation.
  // Les options (sièges bébé, GPS…) sont décrites dans le champ `options`
  // (JSON) par le site public ; les réservations saisies dans l'app n'en
  // contiennent pas. On les ventile en lignes réelles au lieu d'imprimer
  // le JSON brut sur la facture.
  // ---------------------------------------------------------------------
  const optionsInfo = parseReservationOptions(reservation.options);

  // Sous-total "location" : pour une réservation web, subtotalHT peut inclure
  // les options (sémantique historique du site). On isole donc la location.
  // Le site écrit `locationHT` (nouveau format) ; `subtotalHT` reste accepté
  // pour les réservations déjà enregistrées avec l'ancien format.
  const declaredSubtotal = optionsInfo?.locationHT ?? optionsInfo?.subtotalHT ?? null;
  const optionsHT = optionsInfo?.optionsHT ?? 0;
  const locationHT = Math.max(
    0,
    declaredSubtotal !== null && declaredSubtotal + optionsHT === reservation.subtotalHT
      ? declaredSubtotal
      : reservation.subtotalHT - optionsHT
  );

  const lines: Array<{
    designation: string;
    quantity: number;
    unitPriceHT: number;
    totalHT: number;
  }> = [
    {
      designation: `Location ${reservation.vehicle.brand} ${reservation.vehicle.model} (${reservation.vehicle.category.name}) — ${reservation.days} jour(s)`,
      quantity: reservation.days,
      unitPriceHT: reservation.dailyPriceHT,
      totalHT: locationHT,
    },
  ];

  // Une ligne par option tarifée (prix unitaire HT × nombre de jours)
  for (const opt of optionsInfo?.options ?? []) {
    lines.push({
      designation: `Option : ${opt.label}`,
      quantity: opt.days || reservation.days || 1,
      unitPriceHT: opt.pricePerDayHT || 0,
      totalHT: opt.totalHT || 0,
    });
  }

  // Options présentes mais non détaillées (ancien format) : on les signale
  // explicitement plutôt que de recopier le JSON.
  if (optionsInfo && optionsInfo.options.length === 0 && (optionsInfo.optionsHT ?? 0) === 0) {
    const labels = optionsInfo.labels ?? [];
    if (labels.length) {
      lines.push({
        designation: `Options : ${labels.join(", ")}`,
        quantity: 1,
        unitPriceHT: 0,
        totalHT: 0,
      });
    }
  }

  const subtotalHT = lines.reduce((sum, l) => sum + l.totalHT, 0);
  // Les tarifs de location sont TTC. On recopie les totaux stockés plutôt
  // que de rajouter 20 % (tvaRate = 0 sur les nouvelles réservations ;
  // les anciennes conservent leur tvaRate / tvaAmount / totalTTC).
  const tvaRate = reservation.tvaRate ?? 0;
  const tvaAmount = reservation.tvaAmount ?? 0;
  const totalTTC = reservation.totalTTC;

  // Numérotation séquentielle — avec reprise en cas de collision
  // (deux factures créées au même instant pouvaient porter le même numéro).
  const year = new Date().getFullYear();
  let number = "";

  const issueDate = new Date();
  const dueDate = new Date(issueDate.getTime() + 30 * 24 * 60 * 60 * 1000);

  const clientName = reservation.client.type === "company"
    ? (reservation.client.companyName || `${reservation.client.firstName} ${reservation.client.lastName}`)
    : `${reservation.client.firstName} ${reservation.client.lastName}`;

  const count = await db.invoice.count({ where: { number: { startsWith: `FACT-${year}-` } } });

  const invoiceData = {
    data: {
      number: "",
      reservationId,
      clientId: reservation.client.id,
      clientName,
      clientCin: reservation.client.cin || reservation.client.passportNumber,
      clientPhone: reservation.client.phone,
      clientEmail: reservation.client.email,
      clientAddress: reservation.client.address,
      clientCity: reservation.client.city,
      clientCompany: reservation.client.companyName,
      clientIce: null,
      vehicleLabel: `${reservation.vehicle.brand} ${reservation.vehicle.model} · ${reservation.vehicle.plate}`,
      startDate: reservation.startDate,
      endDate: reservation.endDate,
      days: reservation.days,
      lines: JSON.stringify(lines),
      subtotalHT,
      tvaRate,
      tvaAmount,
      totalTTC,
      paymentStatus: reservation.paymentStatus,
      paymentMethod: reservation.paymentMethod,
      paidAmount: reservation.paidAmount,
      depositAmount: reservation.depositAmount,
      depositStatus: "pending",
      status: reservation.paymentStatus === "paid" ? "paid" : "issued",
      issueDate,
      dueDate,
    },
  };

  // Jusqu'à 10 tentatives en cas de numéro déjà pris (course concurrente)
  let invoice: Invoice | null = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    number = `FACT-${year}-${String(count + 1 + attempt).padStart(4, "0")}`;
    try {
      invoice = await db.invoice.create({ data: { ...invoiceData.data, number } });
      break;
    } catch (e: any) {
      if (e?.code !== "P2002") throw e; // autre erreur → remontée telle quelle
    }
  }

  if (!invoice) {
    return NextResponse.json(
      { error: "Impossible de générer un numéro de facture unique. Réessayez." },
      { status: 409 }
    );
  }

  return NextResponse.json(invoice, { status: 201 });
}

// ---------------------------------------------------------------------------
// Lecture du champ `options` (JSON) écrit par le site public.
// Format attendu :
//   { ids: [...], options: [{ label, pricePerDayHT, days, totalHT }],
//     optionsHT: 200, optionsList: [...] }
// Reste tolérant : un champ absent ou un JSON invalide ne doit jamais
// faire échouer la facturation.
// ---------------------------------------------------------------------------
interface OptionLine {
  label: string;
  pricePerDayHT?: number;
  days?: number;
  totalHT?: number;
}

function parseReservationOptions(raw: string | null): {
  options: OptionLine[];
  optionsHT: number;
  subtotalHT: number | null;
  locationHT: number | null;
  labels: string[];
} | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    const options: OptionLine[] = Array.isArray(parsed.options)
      ? parsed.options
          .filter((o: any) => o && typeof o === "object")
          .map((o: any) => ({
            label: String(o.label ?? o.id ?? "Option"),
            pricePerDayHT: Number(o.pricePerDayHT) || 0,
            days: Number(o.days) || undefined,
            totalHT: Number(o.totalHT) || 0,
          }))
      : [];

    return {
      options,
      optionsHT: Number(parsed.optionsHT) || 0,
      subtotalHT: Number.isFinite(Number(parsed.subtotalHT)) ? Number(parsed.subtotalHT) : null,
      locationHT: Number.isFinite(Number(parsed.locationHT)) ? Number(parsed.locationHT) : null,
      labels: Array.isArray(parsed.ids) ? parsed.ids.map(String) : [],
    };
  } catch {
    return null;
  }
}
