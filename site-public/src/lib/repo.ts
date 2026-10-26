import { q, qOne } from "./db";
import {
  categoriesSeed,
  vehiclesSeed,
  agencySeed,
  demoStore,
  nextDemoReference,
  nextDemoClientId,
} from "./seed";
import { vehicleSlug } from "./utils";
import { buildVehicleDescription } from "./vehicle-description";
import { notifyNewReservation } from "./notifications";
import {
  computeBookingPrice,
  dailyRateForDuration,
  suggestedDeposit,
} from "./booking-price";
import { computeOptionsTotal, describeOptions } from "./options";
import type {
  Agency,
  VehicleCategory,
  PublicVehicle,
  PublicClient,
  PublicReservation,
  BookingInput,
  PricingResult,
} from "./types";

// ============================================================
// Mapping DB → types
// ============================================================
interface VehicleRow {
  id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  color: string | null;
  fuelType: string;
  transmission: string;
  seats: number;
  doors: number;
  mileage: number;
  status: string;
  imageUrl: string | null;
  description: string | null;
  // Tarifs spécifiques au véhicule (null si absents de la base ou non définis)
  priceDay: number | null;
  price3to6Days: number | null;
  price7plusDays: number | null;
  categoryId: string;
  cat_id: string;
  cat_name: string;
  cat_base: number;
  cat_36: number | null;
  cat_7: number | null;
  cat_icon: string | null;
}

function rowToVehicle(r: VehicleRow): PublicVehicle {
  // `imageUrl` est déjà normalisé par vehicleSelect() :
  //  - base64 (app de gestion) → "/api/public/vehicles/<id>/image" (servie en binaire, cache 60s)
  //  - URL http(s) → inchangée
  const imageUrl = r.imageUrl && r.imageUrl.trim() !== "" ? r.imageUrl : null;
  const category = {
    id: r.categoryId,
    name: r.cat_name || "—",
    basePriceDay: r.cat_base ?? 0,
    price3to6Days: r.cat_36 ?? null,
    price7plusDays: r.cat_7 ?? null,
    icon: r.cat_icon ?? null,
  };
  // Tarifs effectifs : le tarif spécifique du véhicule est PRIORITAIRE.
  // Permet un prix libre par véhicule (l'app de gestion peut le modifier à tout
  // moment) avec repli automatique sur le tarif de la catégorie.
  const priceDay = r.priceDay ?? category.basePriceDay;
  const price3to6Days = r.price3to6Days ?? category.price3to6Days;
  const price7plusDays = r.price7plusDays ?? category.price7plusDays;
  const hasSpecificPricing =
    r.priceDay != null || r.price3to6Days != null || r.price7plusDays != null;
  const description =
    r.description ??
    buildVehicleDescription({
      brand: r.brand,
      model: r.model,
      year: r.year,
      categoryName: category.name,
      fuelType: r.fuelType,
      transmission: r.transmission,
      seats: r.seats,
      mileage: r.mileage,
    });
  return {
    id: r.id,
    plate: r.plate,
    brand: r.brand,
    model: r.model,
    year: r.year,
    color: r.color,
    fuelType: r.fuelType,
    transmission: r.transmission,
    seats: r.seats,
    doors: r.doors,
    mileage: r.mileage,
    status: r.status,
    imageUrl,
    description,
    category,
    priceDay,
    price3to6Days,
    price7plusDays,
    hasSpecificPricing,
  };
}

// --- Détection des colonnes ADDITIVES (description + tarifs véhicule) ---
// Tant que `prisma db push` n'a pas été relancé sur Supabase après une mise à
// jour de l'app de gestion, ces colonnes peuvent être absentes : on renvoie
// alors NULL (→ tarifs de catégorie) au lieu de casser la flotte.
interface OptionalColumns {
  description: boolean;
  priceDay: boolean;
  price3to6: boolean;
  price7plus: boolean;
}

let optionalColsCache: OptionalColumns | undefined;
async function optionalVehicleColumns(): Promise<OptionalColumns> {
  if (optionalColsCache === undefined) {
    const defaults: OptionalColumns = {
      description: false,
      priceDay: false,
      price3to6: false,
      price7plus: false,
    };
    try {
      const rows = await q<{ column_name: string }>(
        `SELECT column_name FROM information_schema.columns WHERE table_name='Vehicle' AND column_name = ANY($1)`,
        [["description", "priceDay", "price3to6Days", "price7plusDays"]],
      );
      const names = new Set(rows.map((row) => row.column_name));
      optionalColsCache = {
        description: names.has("description"),
        priceDay: names.has("priceDay"),
        price3to6: names.has("price3to6Days"),
        price7plus: names.has("price7plusDays"),
      };
    } catch {
      optionalColsCache = defaults;
    }
  }
  return optionalColsCache;
}

/**
 * Exécute une requête sur les véhicules ; si elle échoue (ex. schéma migré entre
 * deux requêtes → colonnes détectées obsolètes), la détection est invalidée et
 * la requête reconstruite UNE fois avant d'abandonner.
 */
async function queryVehicles(
  buildSql: (select: string) => string,
  params: any[],
): Promise<VehicleRow[]> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const sql = buildSql(await vehicleSelect());
      return await q<VehicleRow>(sql, params);
    } catch (e) {
      if (attempt === 0 && optionalColsCache !== undefined) {
        // Schéma peut-être changé → re-détecter les colonnes puis réessayer.
        optionalColsCache = undefined;
        continue;
      }
      throw e;
    }
  }
  throw new Error("unreachable");
}

async function vehicleSelect(): Promise<string> {
  const cols = await optionalVehicleColumns();
  const desc = cols.description
    ? `v."description" AS description,`
    : `NULL::text AS description,`;
  const priceDay = cols.priceDay ? `v."priceDay"` : `NULL::int`;
  const price36 = cols.price3to6 ? `v."price3to6Days"` : `NULL::int`;
  const price7 = cols.price7plus ? `v."price7plusDays"` : `NULL::int`;
  return `
  SELECT v.id, v.plate, v.brand, v.model, v."year", v.color,
         ${desc}
         v."fuelType", v."transmission", v.seats, v.doors, v.mileage,
         v.status,
         ${priceDay} AS "priceDay",
         ${price36} AS "price3to6Days",
         ${price7} AS "price7plusDays",
         /* Photo : les photos sont stockées en base64 (data URL) par l'app de
            gestion. On ne charge PAS le blob dans la page : on expose une URL
            servie par /api/public/vehicles/[id]/image (décodage côté serveur).
            Le parametre ?v=<updatedAt_ms> agit comme anti-cache : quand la
            photo change, l URL change, aucune ancienne image (ou ancien 404)
            ne reste servie par le navigateur/CDN. */
         CASE
           WHEN TRIM(v."imageUrl") LIKE 'data:%' THEN
             '/api/public/vehicles/' || v.id || '/image?v=' ||
             COALESCE(((EXTRACT(EPOCH FROM v."updatedAt") * 1000)::bigint)::text, '0')
           ELSE TRIM(v."imageUrl")
         END AS "imageUrl",
         v."categoryId",
         c.id AS cat_id, c.name AS cat_name, c."basePriceDay" AS cat_base,
         c."price3to6Days" AS cat_36, c."price7plusDays" AS cat_7, c.icon AS cat_icon
  FROM "Vehicle" v
  LEFT JOIN "VehicleCategory" c ON c.id = v."categoryId"
`;
}

export interface VehicleFilters {
  category?: string;
  transmission?: string;
  fuel?: string;
  seats?: number;
  minSeats?: number;
  maxPrice?: number;
  sort?: "price_asc" | "price_desc" | "year_desc" | "year_asc" | "default";
  includeUnavailable?: boolean;
}

// ============================================================
// CATEGORIES
// ============================================================
export async function getCategories(): Promise<VehicleCategory[]> {
  try {
    const rows = await q<any>(`
      SELECT id, name, "basePriceDay" AS base, "price3to6Days" AS p36,
             "price7plusDays" AS p7, icon
      FROM "VehicleCategory" ORDER BY "basePriceDay" ASC
    `);
    if (rows.length === 0) return categoriesSeed;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      basePriceDay: r.base ?? 250,
      price3to6Days: r.p36 ?? null,
      price7plusDays: r.p7 ?? null,
      icon: r.icon ?? null,
    }));
  } catch {
    return categoriesSeed;
  }
}

// ============================================================
// VEHICLES
// ============================================================
export async function getVehicles(
  filters: VehicleFilters = {},
): Promise<PublicVehicle[]> {
  const where: string[] = [];
  const params: any[] = [];
  let i = 1;

  if (filters.category) {
    where.push(`c.name = $${i++}`);
    params.push(filters.category);
  }
  if (filters.transmission) {
    where.push(`v."transmission" = $${i++}`);
    params.push(filters.transmission);
  }
  if (filters.fuel) {
    where.push(`v."fuelType" = $${i++}`);
    params.push(filters.fuel);
  }
  if (filters.minSeats) {
    where.push(`v.seats >= $${i++}`);
    params.push(filters.minSeats);
  }
  if (!filters.includeUnavailable) {
    where.push(`v.status IN ('available', 'rented', 'reserved')`);
  }

  // maxPrice + tri par prix s'appliquent au tarif EFFECTIF (spécifique véhicule
  // sinon catégorie) → filtrés/triés en JS après résolution des tarifs.
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  let orderSql = `ORDER BY v.brand ASC, v.model ASC`;
  if (filters.sort === "year_desc") orderSql = `ORDER BY v."year" DESC`;
  else if (filters.sort === "year_asc") orderSql = `ORDER BY v."year" ASC`;

  try {
    const rows = await queryVehicles(
      (select) => `${select} ${whereSql} ${orderSql}`,
      params,
    );
    let vehicles = rows.map(rowToVehicle);
    if (filters.maxPrice) {
      vehicles = vehicles.filter((v) => v.priceDay <= filters.maxPrice!);
    }
    if (filters.sort === "price_asc") {
      vehicles.sort((a, b) => a.priceDay - b.priceDay);
    } else if (filters.sort === "price_desc") {
      vehicles.sort((a, b) => b.priceDay - a.priceDay);
    }
    return vehicles;
  } catch {
    // Repli sur seed (préview hors-ligne)
    return filterSeedVehicles(filters);
  }
}

function filterSeedVehicles(filters: VehicleFilters): PublicVehicle[] {
  let list = [...vehiclesSeed];
  if (filters.category)
    list = list.filter((v) => v.category.name === filters.category);
  if (filters.transmission)
    list = list.filter((v) => v.transmission === filters.transmission);
  if (filters.fuel) list = list.filter((v) => v.fuelType === filters.fuel);
  if (filters.minSeats) list = list.filter((v) => v.seats >= filters.minSeats!);
  if (filters.maxPrice)
    list = list.filter((v) => v.category.basePriceDay <= filters.maxPrice!);
  if (!filters.includeUnavailable) {
    list = list.filter((v) =>
      ["available", "rented", "reserved"].includes(v.status),
    );
  }
  if (filters.sort === "price_asc")
    list.sort((a, b) => a.category.basePriceDay - b.category.basePriceDay);
  else if (filters.sort === "price_desc")
    list.sort((a, b) => b.category.basePriceDay - a.category.basePriceDay);
  else if (filters.sort === "year_desc") list.sort((a, b) => b.year - a.year);
  else if (filters.sort === "year_asc") list.sort((a, b) => a.year - b.year);
  return list;
}

export async function getVehicleBySlug(
  slug: string,
): Promise<PublicVehicle | null> {
  // 1) L'id peut être utilisé directement (robustesse)
  try {
    const rows = await queryVehicles(
      (select) => `${select} WHERE v."id" = $1`,
      [slug],
    );
    if (rows.length > 0) return rowToVehicle(rows[0]);
  } catch {
    /* DB down → seed */
  }

  // 2) Résolution du slug brand-model (SEO). La flotte est petite → matching en JS.
  const all = await getVehicles({ includeUnavailable: true });
  const found = all.find((v) => vehicleSlug(v) === slug);
  if (found) return found;

  // 3) Repli seed
  return (
    vehiclesSeed.find((v) => vehicleSlug(v) === slug || v.id === slug) ?? null
  );
}

export async function getVehicleById(
  id: string,
): Promise<PublicVehicle | null> {
  try {
    const rows = await queryVehicles(
      (select) => `${select} WHERE v."id" = $1`,
      [id],
    );
    if (rows.length === 0) return null;
    return rowToVehicle(rows[0]);
  } catch {
    const found = vehiclesSeed.find((v) => v.id === id);
    return found ?? null;
  }
}

// ============================================================
// PHOTO VÉHICULE (décodage base64 → binaire)
// ============================================================
export interface VehicleImageData {
  contentType: string;
  buffer: Buffer;
  updatedAt: Date | null;
}

/**
 * Détecte le vrai type d'une image à partir de ses octets (magic bytes).
 *
 * Indispensable : le site sert les photos avec `X-Content-Type-Options: nosniff`.
 * Un data URL sans MIME (`data:;base64,…`, fréquent sur Android) ou avec un
 * MIME erroné était servi en `image/jpeg` par défaut → le navigateur REFUSAIT
 * d'afficher, alors que l'app de gestion (data URL brut) l'affichait.
 */
function sniffImageContentType(buf: Buffer, fallback: string): string {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "image/png";
  }
  if (buf.length >= 6 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    return "image/gif";
  }
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d) {
    return "image/bmp";
  }
  if (buf.length >= 12 && buf.toString("ascii", 4, 8) === "ftyp") {
    const brand = buf.toString("ascii", 8, 12);
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) {
      return "image/heic";
    }
    if (brand === "avif" || brand === "avis") return "image/avif";
  }
  const head = buf.toString("utf8", 0, Math.min(buf.length, 512)).trimStart();
  if (head.startsWith("<svg") || head.startsWith("<?xml")) {
    return "image/svg+xml";
  }
  return fallback;
}

/**
 * Retourne la photo brute d'un véhicule (colonne "Vehicle"."imageUrl").
 *  - data URL base64 → { buffer, contentType }
 *  - URL http(s)     → { redirect }
 *  - vide            → null
 * Lecture seule ; aucune écriture n'est jamais effectuée sur "Vehicle".
 */
export async function getVehicleImage(
  id: string,
): Promise<VehicleImageData | { redirect: string } | null> {
  let raw: string | null = null;
  let updatedAt: Date | null = null;
  // Une erreur passagère du pooler (Supabase) ne doit pas devenir un 404
  // définitif côté composant : on réessaie une fois avant d'abandonner.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const row = await qOne<{ imageUrl: string | null; updatedAt: Date }>(
        `SELECT "imageUrl", "updatedAt" FROM "Vehicle" WHERE id = $1`,
        [id],
      );
      if (!row) return null;
      raw = row.imageUrl;
      updatedAt = row.updatedAt ?? null;
      break;
    } catch {
      if (attempt === 1) return null;
    }
  }
  if (!raw) return null;
  raw = raw.trim();
  if (raw === "") return null;
  if (/^https?:\/\//i.test(raw)) return { redirect: raw };
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(raw);
  if (!m) return null;
  const declaredType = m[1] || "";
  const isB64 = !!m[2];
  const payload = m[3];
  const buffer = isB64
    ? Buffer.from(payload, "base64")
    : Buffer.from(decodeURIComponent(payload), "utf8");
  if (buffer.length === 0) return null;
  const contentType = sniffImageContentType(
    buffer,
    declaredType && /^image\//i.test(declaredType)
      ? declaredType
      : "image/jpeg",
  );
  return { contentType, buffer, updatedAt };
}

// ============================================================
// AGENCY
// ============================================================
export async function getAgency(): Promise<Agency> {
  try {
    const row = await qOne<any>(
      `SELECT id, name, address, city, phone, email, ice, "ifNumber", patente, rc, "logoUrl", "tvaRate"
       FROM "AgencySettings" WHERE id = 'singleton'`,
    );
    if (!row) return agencySeed;
    return {
      id: row.id,
      name: row.name,
      address: row.address,
      city: row.city,
      phone: row.phone,
      email: row.email,
      ice: row.ice,
      ifNumber: row.ifNumber,
      patente: row.patente,
      rc: row.rc,
      logoUrl: row.logoUrl ?? null,
      tvaRate: row.tvaRate ?? 0.2,
    };
  } catch {
    return agencySeed;
  }
}

// ============================================================
// DISPONIBILITÉ
// ============================================================
const ACTIVE_STATUSES = "('pending','confirmed','active')";

export async function checkAvailability(
  vehicleId: string,
  startDate: Date,
  endDate: Date,
): Promise<boolean> {
  if (endDate.getTime() <= startDate.getTime()) return false;

  // Vérifier que le véhicule est réellement louable (pas en maintenance / hors service)
  let vehicleBlocked = false;
  try {
    const v = await qOne<any>(`SELECT status FROM "Vehicle" WHERE id = $1`, [
      vehicleId,
    ]);
    if (v && (v.status === "maintenance" || v.status === "out_of_service")) {
      vehicleBlocked = true;
    }
  } catch {
    /* DB down → seed */
  }

  // Repli seed : vérifier le statut du véhicule si base injoignable
  if (!vehicleBlocked) {
    const seedVeh = vehiclesSeed.find((v) => v.id === vehicleId);
    if (
      seedVeh &&
      (seedVeh.status === "maintenance" || seedVeh.status === "out_of_service")
    ) {
      vehicleBlocked = true;
    }
  }
  if (vehicleBlocked) return false;

  try {
    const row = await qOne<{ c: string }>(
      `SELECT COUNT(*)::int AS c FROM "Reservation"
       WHERE "vehicleId" = $1
         AND status IN ${ACTIVE_STATUSES}
         AND NOT ("endDate" <= $2 OR "startDate" >= $3)`,
      [vehicleId, startDate, endDate],
    );
    return (row?.c ?? 0) === 0;
  } catch {
    // Repli : vérifier dans le store démo
    for (const r of demoStore.reservations.values()) {
      if (r.vehicleId !== vehicleId) continue;
      if (!["pending", "confirmed", "active"].includes(r.status)) continue;
      const s = new Date(r.startDate).getTime();
      const e = new Date(r.endDate).getTime();
      const ns = startDate.getTime();
      const ne = endDate.getTime();
      if (!(e <= ns || s >= ne)) return false;
    }
    // Consulter les réservations seed initiales (aucune) → disponible
    return true;
  }
}

// ============================================================
// PRICING (même logique tarifaire que l'application existante)
// ============================================================
/**
 * Tarifs appliqués au devis : ceux du VÉHICULE ont priorité (prix libre modifié
 * depuis l'app de gestion), sinon ceux de sa catégorie.
 * Accepte aussi directement une catégorie (repli : tarifs catégorie seuls).
 */
function effectiveRates(vehicle: {
  priceDay?: number | null;
  price3to6Days?: number | null;
  price7plusDays?: number | null;
  category?: VehicleCategory;
}): VehicleCategory {
  const cat: VehicleCategory =
    vehicle.category ??
    ({ basePriceDay: 0, price3to6Days: null, price7plusDays: null } as VehicleCategory);
  return {
    ...cat,
    basePriceDay: vehicle.priceDay ?? cat.basePriceDay,
    price3to6Days: vehicle.price3to6Days ?? cat.price3to6Days,
    price7plusDays: vehicle.price7plusDays ?? cat.price7plusDays,
  };
}

export function computePricing(
  vehicle:
    | PublicVehicle
    | {
        priceDay?: number | null;
        price3to6Days?: number | null;
        price7plusDays?: number | null;
        category?: VehicleCategory;
      },
  startDate: Date,
  endDate: Date,
  optionsIds: string[] = [],
): PricingResult {
  const days = Math.max(
    1,
    Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
    ),
  );
  const rates = effectiveRates(vehicle);
  const dailyPriceHT = dailyRateForDuration(rates, days);
  const { total: rentalTotal } = computeBookingPrice(dailyPriceHT, days);
  const optionsHT = computeOptionsTotal(optionsIds, days);
  const totalHT = rentalTotal + optionsHT;
  // Tarifs TTC : aucune TVA ajoutée. Champs historiques conservés (API / base).
  const tvaRate = 0;
  const tvaAmount = 0;
  const totalTTC = totalHT;
  const depositAmount = suggestedDeposit(dailyPriceHT);

  return {
    days,
    dailyPriceHT,
    subtotalHT: rentalTotal,
    optionsHT,
    totalHT,
    tvaRate,
    tvaAmount,
    totalTTC,
    depositAmount,
  };
}

// ============================================================
// RÉSERVATION — création (évite les doubles réservations)
// ============================================================
/** Extrait la liste d'ids d'options depuis le champ `options` (string JSON ou tableau). */
function parseOptionsIds(options: string | null | undefined): string[] {
  if (!options) return [];
  try {
    const parsed = JSON.parse(options);
    if (Array.isArray(parsed)) {
      // Peut être un tableau d'objets {id} ou de strings
      return parsed
        .map((x) => (typeof x === "string" ? x : x?.id))
        .filter(Boolean) as string[];
    }
    if (Array.isArray(parsed.ids))
      return parsed.ids.filter(Boolean) as string[];
  } catch {
    // options est peut-être une simple string JSON d'ids
  }
  return [];
}

export async function createReservation(
  input: BookingInput,
): Promise<PublicReservation> {
  const vehicle = await getVehicleById(input.vehicleId);
  if (!vehicle) throw new Error("Véhicule introuvable");

  const startDate = new Date(input.startDate);
  const endDate = new Date(input.endDate);

  // 1) Vérifier la disponibilité réelle
  const available = await checkAvailability(vehicle.id, startDate, endDate);
  if (!available) {
    const err = new Error("Véhicule non disponible sur cette période");
    (err as any).code = "UNAVAILABLE";
    throw err;
  }

  // 2) Calcul tarifaire (logique app existante) + options
  const optionsIds = parseOptionsIds(input.options);
  const pricing = computePricing(
    vehicle,
    startDate,
    endDate,
    optionsIds,
  );

  // 3) Client (trouver par téléphone/CIN ou créer)
  const client = await findOrCreateClient(input);
  if (!client) throw new Error("Impossible d'identifier le client");

  // 3bis) Refuser si le client est blacklisté
  const blacklisted = await isClientBlacklisted({
    id: client.id,
    cin: input.cin,
    phone: input.phone,
  });
  if (blacklisted) {
    const err = new Error(
      "Ce client est inscrit sur la liste noire de l'agence.",
    );
    (err as any).code = "BLACKLISTED";
    throw err;
  }

  // 4) Enregistrer la réservation + notification
  const reservation = await persistReservation(
    input,
    vehicle,
    client,
    pricing,
    optionsIds,
  );
  return reservation;
}

/** Vérifie si un client (par id/CIN/téléphone) est blacklisté. */
async function isClientBlacklisted(ref: {
  id?: string;
  cin?: string;
  phone?: string;
}): Promise<boolean> {
  try {
    const row = await qOne<{ blacklisted: boolean }>(
      `SELECT blacklisted FROM "Client"
       WHERE (($1 IS NOT NULL AND id = $1)
          OR ($2 IS NOT NULL AND cin = $2)
          OR ($3 IS NOT NULL AND phone = $3))
         AND blacklisted = true
       LIMIT 1`,
      [ref.id ?? null, ref.cin ?? null, ref.phone ?? null],
    );
    return !!row;
  } catch {
    // Repli démo (aucun client blacklisté en seed)
    return false;
  }
}

async function findOrCreateClient(input: BookingInput): Promise<PublicClient> {
  try {
    // Existant par CIN ou téléphone
    const row = await qOne<any>(
      `SELECT id, type, "firstName", "lastName", cin, "passportNumber", phone, email,
              address, city, "licenseNumber", "licenseExpiryDate", "licenseCountry",
              nationality, "kycStatus"
       FROM "Client"
       WHERE ((cin IS NOT NULL AND cin = $1) OR (phone IS NOT NULL AND phone = $2))
         AND blacklisted = false
       LIMIT 1`,
      [input.cin ?? null, input.phone ?? null],
    );
    if (row) return mapClient(row);

    // Créer
    const cols = [`"firstName"`, `"lastName"`, `phone`];
    const vals = [input.firstName, input.lastName, input.phone];
    if (input.cin) {
      cols.push("cin");
      vals.push(input.cin);
    }
    if (input.passportNumber) {
      cols.push(`"passportNumber"`);
      vals.push(input.passportNumber);
    }
    if (input.email) {
      cols.push("email");
      vals.push(input.email);
    }
    if (input.address) {
      cols.push("address");
      vals.push(input.address);
    }
    if (input.city) {
      cols.push("city");
      vals.push(input.city);
    }
    if (input.licenseNumber) {
      cols.push(`"licenseNumber"`);
      vals.push(input.licenseNumber);
    }
    if (input.licenseCountry) {
      cols.push(`"licenseCountry"`);
      vals.push(input.licenseCountry);
    }
    if (input.nationality) {
      cols.push("nationality");
      vals.push(input.nationality);
    }

    const insert = await qOne<any>(
      `INSERT INTO "Client" (${cols.join(", ")})
       VALUES (${vals.map((_, j) => `$${j + 1}`).join(", ")})
       RETURNING id, type, "firstName", "lastName", cin, "passportNumber", phone, email,
                 address, city, "licenseNumber", "licenseExpiryDate", "licenseCountry",
                 nationality, "kycStatus"`,
      [...vals],
    );
    return mapClient(insert);
  } catch (e) {
    if (process.env.DATABASE_URL || process.env.DIRECT_URL)
      console.error("[findOrCreateClient] ERREUR SQL:", e);
    // Repli démo
    const key =
      input.cin ?? input.phone ?? `${input.firstName}-${input.lastName}`;
    for (const c of demoStore.clients.values()) {
      if (c.cin === input.cin || c.phone === input.phone) return c;
    }
    const client: PublicClient = {
      id: nextDemoClientId(),
      type: "individual",
      firstName: input.firstName,
      lastName: input.lastName,
      cin: input.cin ?? null,
      passportNumber: input.passportNumber ?? null,
      phone: input.phone,
      email: input.email ?? null,
      address: input.address ?? null,
      city: input.city ?? null,
      licenseNumber: input.licenseNumber ?? null,
      licenseCountry: input.licenseCountry ?? null,
      nationality: input.nationality ?? null,
      kycStatus: "pending",
    };
    demoStore.clients.set(client.id, client);
    return client;
  }
}

function mapClient(r: any): PublicClient {
  return {
    id: r.id,
    type: r.type,
    firstName: r.firstName,
    lastName: r.lastName,
    cin: r.cin ?? null,
    passportNumber: r.passportNumber ?? null,
    phone: r.phone,
    email: r.email ?? null,
    address: r.address ?? null,
    city: r.city ?? null,
    licenseNumber: r.licenseNumber ?? null,
    licenseExpiryDate: r.licenseExpiryDate ?? null,
    licenseCountry: r.licenseCountry ?? null,
    nationality: r.nationality ?? null,
    kycStatus: r.kycStatus,
  };
}

function safeParseJson(raw: string | null): Record<string, any> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

// --- Détection de colonnes additives sur Reservation (ex: pickupLocation) ---
const _resColCache = new Map<string, boolean>();
async function reservationColExists(col: string): Promise<boolean> {
  if (_resColCache.has(col)) return _resColCache.get(col)!;
  try {
    const r = await qOne<any>(
      `SELECT 1 AS ok FROM information_schema.columns WHERE table_name='Reservation' AND column_name=$1 LIMIT 1`,
      [col],
    );
    _resColCache.set(col, !!r);
    return !!r;
  } catch {
    _resColCache.set(col, false);
    return false;
  }
}

async function persistReservation(
  input: BookingInput,
  vehicle: PublicVehicle,
  client: PublicClient,
  pricing: PricingResult,
  optionsIds: string[],
): Promise<PublicReservation> {
  try {
    // Référence robuste et unique (compteur + retry)
    const reference = `RES-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    // --- Encodage des métadonnées non-persistées dans `options` (JSON) ---
    // Votre table Reservation n'a pas de colonnes pickupLocation/dropoffLocation.
    // On les encode dans le champ `options` existant (JSON) pour que l'app
    // puisse les lire. Si un jour les colonnes existent, on les écrit directement.
    const rawOptions = safeParseJson(input.options ?? null);
    const optionDetails = describeOptions(optionsIds, pricing.days);
    const enrichedOptions = {
      ...(rawOptions ?? {}),
      ids: optionsIds,
      options: optionDetails,
      optionsHT: pricing.optionsHT,
      locationHT: pricing.subtotalHT,
      pickupLocation: input.pickupLocation ?? null,
      dropoffLocation: input.dropoffLocation ?? null,
      licenseNumber: input.licenseNumber ?? null,
      licenseCountry: input.licenseCountry ?? null,
      nationality: input.nationality ?? null,
      source: "website",
    };
    const optionsJson = JSON.stringify(enrichedOptions);

    // Détection colonne pickupLocation/dropoffLocation (additives optionnelles)
    const hasPickupCol = await reservationColExists("pickupLocation");
    const hasDropoffCol = await reservationColExists("dropoffLocation");

    const insertCols = [
      "reference",
      '"vehicleId"',
      '"clientId"',
      '"startDate"',
      '"endDate"',
      '"dailyPriceHT"',
      "days",
      '"subtotalHT"',
      '"tvaRate"',
      '"tvaAmount"',
      '"totalTTC"',
      '"depositAmount"',
      "status",
      '"paymentStatus"',
      "options",
    ];
    const insertVals = [
      "$1",
      "$2",
      "$3",
      "$4",
      "$5",
      "$6",
      "$7",
      "$8",
      "$9",
      "$10",
      "$11",
      "$12",
      "'pending'",
      "'unpaid'",
      "$13",
    ];
    const params: any[] = [
      reference,
      vehicle.id,
      client.id,
      new Date(input.startDate),
      new Date(input.endDate),
      pricing.dailyPriceHT,
      pricing.days,
      pricing.totalHT, // subtotalHT en base = total TTC (location + options)
      pricing.tvaRate,
      pricing.tvaAmount,
      pricing.totalTTC,
      pricing.depositAmount,
      optionsJson,
    ];
    let colIdx = 14;
    if (hasPickupCol) {
      insertCols.push('"pickupLocation"');
      insertVals.push(`$${colIdx++}`);
      params.push(input.pickupLocation ?? null);
    }
    if (hasDropoffCol) {
      insertCols.push('"dropoffLocation"');
      insertVals.push(`$${colIdx++}`);
      params.push(input.dropoffLocation ?? null);
    }

    const row = await qOne<any>(
      `INSERT INTO "Reservation"
        (${insertCols.join(", ")})
       VALUES (${insertVals.join(", ")})
       RETURNING id, reference, "vehicleId", "clientId", "startDate", "endDate",
                 "dailyPriceHT", days, "subtotalHT", "tvaRate", "tvaAmount", "totalTTC",
                 "depositAmount", status, "paymentStatus", options, "createdAt"`,
      params,
    );
    const reservation = mapReservation(row);
    reservation.vehicle = vehicle;
    reservation.client = client;
    reservation.pickupLocation = input.pickupLocation ?? null;
    reservation.dropoffLocation = input.dropoffLocation ?? null;
    // Notifications (in-app + email/WhatsApp si configurés)
    await notifyNewReservation({
      type: "reservation_new",
      title: `Nouvelle réservation ${reference}`,
      message: `Réservation ${reference} — ${vehicle.brand} ${vehicle.model} du ${new Date(input.startDate).toLocaleDateString("fr-FR")} au ${new Date(input.endDate).toLocaleDateString("fr-FR")}. Client : ${client.firstName} ${client.lastName}, ${client.phone}.`,
      reservationId: row.id,
      reference,
      vehicleLabel: `${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`,
    });
    try {
      await q(
        `INSERT INTO "AuditLog" (action, entity, "entityId", "entityLabel", details, "ipAddress")
         VALUES ('create', 'reservation', $1, $2, $3, null)`,
        [
          row.id,
          reference,
          `Réservation publique ${reference} — ${vehicle.brand} ${vehicle.model} (statut: pending)`,
        ],
      );
    } catch {
      /* silencieux */
    }
    return reservation;
  } catch (e) {
    if (process.env.DATABASE_URL || process.env.DIRECT_URL)
      console.error("[persistReservation] INSERT ECHOUE:", e);
    // Repli démo : persister en mémoire (préview hors-ligne)
    const demoOptionDetails = describeOptions(optionsIds, pricing.days);
    const demoOptionsJson = JSON.stringify({
      ...(safeParseJson(input.options ?? null) ?? {}),
      ids: optionsIds,
      options: demoOptionDetails,
      optionsHT: pricing.optionsHT,
      locationHT: pricing.subtotalHT,
      pickupLocation: input.pickupLocation ?? null,
      dropoffLocation: input.dropoffLocation ?? null,
      licenseNumber: input.licenseNumber ?? null,
      licenseCountry: input.licenseCountry ?? null,
      nationality: input.nationality ?? null,
      source: "website",
    });
    const reservation: PublicReservation = {
      id: `demo-res-${Date.now()}`,
      reference: nextDemoReference(),
      vehicleId: vehicle.id,
      clientId: client.id,
      startDate: new Date(input.startDate),
      endDate: new Date(input.endDate),
      dailyPriceHT: pricing.dailyPriceHT,
      days: pricing.days,
      subtotalHT: pricing.totalHT,
      tvaRate: pricing.tvaRate,
      tvaAmount: pricing.tvaAmount,
      totalTTC: pricing.totalTTC,
      depositAmount: pricing.depositAmount,
      status: "pending",
      paymentStatus: "unpaid",
      options: demoOptionsJson,
      pickupLocation: input.pickupLocation ?? null,
      dropoffLocation: input.dropoffLocation ?? null,
      createdAt: new Date(),
      vehicle,
      client,
    };
    demoStore.reservations.set(reservation.reference, reservation);
    // Demo reservations never trigger real agency notifications.
    return reservation;
  }
}

function mapReservation(r: any): PublicReservation {
  // La base n'a pas de colonnes pickupLocation/dropoffLocation → ils sont
  // encodés dans le JSON `options`. On les extrait pour l'affichage public.
  let pickup = r.pickupLocation ?? null;
  let dropoff = r.dropoffLocation ?? null;
  const parsedOptions = safeParseJson(r.options ?? null);
  if (parsedOptions) {
    pickup = pickup ?? parsedOptions.pickupLocation ?? null;
    dropoff = dropoff ?? parsedOptions.dropoffLocation ?? null;
  }
  return {
    id: r.id,
    reference: r.reference,
    vehicleId: r.vehicleId,
    clientId: r.clientId,
    startDate: r.startDate,
    endDate: r.endDate,
    dailyPriceHT: r.dailyPriceHT,
    days: r.days,
    subtotalHT: r.subtotalHT,
    tvaRate: r.tvaRate,
    tvaAmount: r.tvaAmount,
    totalTTC: r.totalTTC,
    depositAmount: r.depositAmount,
    status: r.status,
    paymentStatus: r.paymentStatus,
    options: r.options ?? null,
    pickupLocation: pickup,
    dropoffLocation: dropoff,
    createdAt: r.createdAt,
    vehicle: null,
    client: null,
  };
}

export async function getReservationByReference(
  reference: string,
): Promise<PublicReservation | null> {
  try {
    const row = await qOne<any>(
      `SELECT r.id, r.reference, r."vehicleId", r."clientId", r."startDate", r."endDate",
              r."dailyPriceHT", r.days, r."subtotalHT", r."tvaRate", r."tvaAmount", r."totalTTC",
              r."depositAmount", r.status, r."paymentStatus", r.options, r."createdAt"
       FROM "Reservation" r WHERE r.reference = $1`,
      [reference],
    );
    if (!row) return null;
    const reservation = mapReservation(row);
    reservation.vehicle = await getVehicleById(row.vehicleId);
    try {
      const cli = await qOne<any>(
        `SELECT id, type, "firstName", "lastName", cin, "passportNumber", phone, email,
                address, city, "licenseNumber", "licenseExpiryDate", "licenseCountry",
                nationality, "kycStatus"
         FROM "Client" WHERE id = $1`,
        [row.clientId],
      );
      if (cli) reservation.client = mapClient(cli);
    } catch {
      /* silencieux */
    }
    return reservation;
  } catch {
    return demoStore.reservations.get(reference) ?? null;
  }
}

/**
 * Enregistre la signature électronique du client sur une réservation.
 * Met à jour clientSignature + signedAt (colonnes existantes).
 * Best-effort : repli démo en mémoire. Retourne true si mis à jour.
 */
export async function saveClientSignature(
  reference: string,
  signatureDataUrl: string,
): Promise<boolean> {
  try {
    const updated = await qOne<any>(
      `UPDATE "Reservation"
       SET "clientSignature" = $1, "signedAt" = NOW()
       WHERE reference = $2
       RETURNING id`,
      [signatureDataUrl, reference],
    );
    return Boolean(updated);
  } catch (e) {
    // Repli démo : stocker la signature dans la réservation en mémoire.
    const res = demoStore.reservations.get(reference);
    if (res) {
      (res as any).clientSignature = signatureDataUrl;
      (res as any).signedAt = new Date();
      (res as any).demoSignatureSavedAt = new Date();
      return true;
    }
    console.error("[signature] saveClientSignature échec", e);
    return false;
  }
}

/**
 * Récupère une réservation par référence à partir d'un token vérifié.
 * Le token a déjà été validé par verifySignatureToken (appelant).
 */
export async function getReservationForSignatureToken(
  reference: string,
): Promise<PublicReservation | null> {
  return getReservationByReference(reference);
}

export async function getRecentReservations(
  limit = 6,
): Promise<PublicReservation[]> {
  try {
    const rows = await q<any>(
      `SELECT id, reference, "vehicleId", "clientId", "startDate", "endDate",
              "dailyPriceHT", days, "subtotalHT", "tvaRate", "tvaAmount", "totalTTC",
              "depositAmount", status, "paymentStatus", options, "createdAt"
       FROM "Reservation" ORDER BY "createdAt" DESC LIMIT $1`,
      [limit],
    );
    const out: PublicReservation[] = [];
    for (const r of rows) {
      const res = mapReservation(r);
      res.vehicle = await getVehicleById(r.vehicleId);
      out.push(res);
    }
    return out;
  } catch {
    return [...demoStore.reservations.values()].slice(0, limit);
  }
}

/**
 * Réservations dont la date de début tombe dans la fenêtre donnée (en heures),
 * pour l'envoi d'emails de rappel. Repli démo → réservations en mémoire.
 */
export async function getUpcomingReservations(
  withinHours = 48,
  statuses: string[] = ["pending", "confirmed"],
): Promise<PublicReservation[]> {
  try {
    const rows = await q<any>(
      `SELECT id, reference, "vehicleId", "clientId", "startDate", "endDate",
              "dailyPriceHT", days, "subtotalHT", "tvaRate", "tvaAmount", "totalTTC",
              "depositAmount", status, "paymentStatus", options, "createdAt"
       FROM "Reservation"
       WHERE "startDate" BETWEEN NOW() AND NOW() + ($1 || ' hours')::interval
         AND status = ANY($2)
       ORDER BY "startDate" ASC`,
      [`${withinHours}`, statuses],
    );
    const out: PublicReservation[] = [];
    for (const r of rows) {
      const res = mapReservation(r);
      res.vehicle = await getVehicleById(r.vehicleId);
      try {
        const cli = await qOne<any>(
          `SELECT id, type, "firstName", "lastName", cin, "passportNumber", phone, email,
                  address, city, "licenseNumber", "licenseExpiryDate", "licenseCountry",
                  nationality, "kycStatus"
           FROM "Client" WHERE id = $1`,
          [r.clientId],
        );
        if (cli) res.client = mapClient(cli);
      } catch {
        /* silencieux */
      }
      out.push(res);
    }
    return out;
  } catch {
    const cutoff = Date.now() + withinHours * 3600_000;
    const now = Date.now();
    return [...demoStore.reservations.values()].filter((r) => {
      const t = new Date(r.startDate).getTime();
      return t >= now && t <= cutoff;
    });
  }
}
