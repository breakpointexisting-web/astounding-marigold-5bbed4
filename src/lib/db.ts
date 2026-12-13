import { PrismaClient } from '@prisma/client'

/**
 * Omit GLOBAL — les gros champs base64 ne sont JAMAIS renvoyés par les
 * requêtes Prisma (ils explosaient le quota d'egress Supabase) :
 *
 *  - Vehicle.imageUrl             data URL de la photo, ~557 Ko par véhicule,
 *                                 renvoyée par chaque liste / fiche / include
 *                                 (servie à la demande via
 *                                 /api/vehicles/[id]/image)
 *  - Reservation.clientSignature  signature base64 PNG (~22 Ko)
 *  - Reservation.ownerSignature   signature base64 PNG (~22 Ko)
 *  - Inspection.signature         signature base64 PNG (~15 Ko)
 *
 * Le `as const` est important : TypeScript sait alors quels champs sont
 * omis (ils deviennent `undefined` dans les types de résultat), donc tout
 * endroit qui en a réellement besoin DOIT le dés-omettre explicitement
 * dans SA requête :
 *
 *  - select: { imageUrl: true }          → route /api/vehicles/[id]/image
 *  - omit:   { clientSignature: false,
 *              ownerSignature: false }   → PDF contrat, detail /api/reservations/[id]
 *  - omit:   { signature: false }        → PDF état des lieux
 *
 * Les écritures ne sont PAS affectées (create/update avec
 * data: { imageUrl: ... } continuent de fonctionner) : l'omit ne filtre
 * que les champs renvoyés, jamais les champs écrits.
 *
 * Nécessite Prisma >= 6.2 (omit API en GA — pas de previewFeatures).
 *
 * CAS PARTICULIER — `User.avatarUrl` (photo de profil, data URL JPEG ~20 Ko)
 * n'est volontairement PAS dans cette liste : un omit global sur une colonne
 * récente casse TOUTES les requêtes `user` tant que `prisma generate` n'a pas
 * été relancé, ce qui rendrait la connexion impossible. La protection est donc
 * assurée autrement : toutes les lectures d'utilisateur passent par un `select`
 * explicite (login, session, api-auth, audit, /api/users…), et la photo n'est
 * lue que par /api/users/[id]/avatar et /api/profile. Toute nouvelle requête
 * `db.user.*` doit conserver un `select` explicite.
 */
const globalOmit = {
  // Les lectures historiques doivent fonctionner avant la migration Finance 01.
  vehicle: { imageUrl: true, agencyId: true },
  reservation: { clientSignature: true, ownerSignature: true },
  inspection: { signature: true },
} as const

function createDb() {
  // --- Bac à sable local UNIQUEMENT (LOCAL_PG_ADAPTER=1) ---------------------
  // Le réseau du bac à sable bloque le téléchargement des moteurs natifs
  // Prisma : on passe alors par le moteur JS/WASM + l'adaptateur `pg`.
  // En production (Vercel/Supabase), cette branche n'est JAMAIS prise :
  // la variable n'y existe pas et le client reste strictement identique.
  if (process.env.LOCAL_PG_ADAPTER === '1') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PrismaPg } = require('@prisma/adapter-pg')
    const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
    return new PrismaClient({
      adapter,
      log: ['error'],
      omit: globalOmit,
    } as ConstructorParameters<typeof PrismaClient>[0])
  }
  // ---------------------------------------------------------------------------

  // Connection pooling for serverless (Vercel)
  // Uses DATABASE_URL (pooler) for queries, DIRECT_URL for migrations
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    omit: globalOmit,
  })
}

type DbClient = ReturnType<typeof createDb>

const globalForPrisma = globalThis as unknown as {
  prisma: DbClient | undefined
}

export const db: DbClient = globalForPrisma.prisma ?? createDb()

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db


// Les écrans de flotte peuvent afficher le rattachement une fois la colonne
// créée. L'inspection du schéma reste en lecture seule et ne masque aucune
// autre panne Prisma. Les écritures Finance gardent leurs contrôles d'accès.
export async function vehicleAgencyReadOptions() {
  const [column] = await db.$queryRaw<{ present: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'Vehicle' AND column_name = 'agencyId'
    ) AS present
  `;
  return { omit: { agencyId: !column?.present } };
}
