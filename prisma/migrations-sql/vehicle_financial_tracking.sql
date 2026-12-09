-- Migration additive : appliquer avec DIRECT_URL avant le déploiement du code.
-- La transaction verrouille les réservations pendant l'initialisation pour ne
-- perdre aucun encaissement concurrent. Réexécutable sans recopier l'historique.
BEGIN;
LOCK TABLE "Reservation" IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE IF NOT EXISTS "RentalPaymentHistory" (
  "id" TEXT PRIMARY KEY,
  "vehicleId" TEXT NOT NULL REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "reservationId" TEXT REFERENCES "Reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "reference" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "occurredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "RentalPaymentHistory_vehicleId_occurredAt_idx" ON "RentalPaymentHistory" ("vehicleId", "occurredAt");
CREATE INDEX IF NOT EXISTS "RentalPaymentHistory_reservationId_idx" ON "RentalPaymentHistory" ("reservationId");

INSERT INTO "RentalPaymentHistory" ("id", "vehicleId", "reservationId", "reference", "amount", "occurredAt")
SELECT 'baseline:' || r."id", r."vehicleId", r."id", r."reference", r."paidAmount", NULL
FROM "Reservation" r
WHERE r."paidAmount" <> 0 AND NOT EXISTS (
  SELECT 1 FROM "RentalPaymentHistory" p WHERE p."reservationId" = r."id"
)
ON CONFLICT ("id") DO NOTHING;

CREATE OR REPLACE FUNCTION record_rental_payment_change() RETURNS trigger AS $$
DECLARE delta INTEGER;
BEGIN
  IF TG_OP = 'INSERT' THEN
    delta := NEW."paidAmount";
  ELSE
    delta := NEW."paidAmount" - OLD."paidAmount";
  END IF;
  IF delta <> 0 THEN
    INSERT INTO "RentalPaymentHistory" ("id", "vehicleId", "reservationId", "reference", "amount", "occurredAt")
    VALUES (gen_random_uuid()::text, NEW."vehicleId", NEW."id", NEW."reference", delta, CURRENT_TIMESTAMP AT TIME ZONE 'UTC');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS "reservation_payment_history" ON "Reservation";
CREATE TRIGGER "reservation_payment_history" AFTER INSERT OR UPDATE OF "paidAmount" ON "Reservation"
FOR EACH ROW EXECUTE FUNCTION record_rental_payment_change();

CREATE TABLE IF NOT EXISTS "VehicleCredit" (
  "id" TEXT PRIMARY KEY,
  "vehicleId" TEXT NOT NULL UNIQUE REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "totalAmount" INTEGER NOT NULL CHECK ("totalAmount" > 0),
  "monthlyAmount" INTEGER NOT NULL CHECK ("monthlyAmount" > 0),
  "firstDueDate" DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE IF NOT EXISTS "VehicleCreditPayment" (
  "id" TEXT PRIMARY KEY,
  "creditId" TEXT NOT NULL REFERENCES "VehicleCredit"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "amount" INTEGER NOT NULL CHECK ("amount" > 0),
  "paidDate" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "VehicleCreditPayment_creditId_paidDate_idx" ON "VehicleCreditPayment" ("creditId", "paidDate");
COMMIT;
