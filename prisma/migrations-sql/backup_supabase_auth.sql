-- Installation unique. Vérifiez d’abord que le hook Custom Access Token est libre.
-- Remplacez les deux valeurs ci-dessous ; aucun mot de passe.
BEGIN;
CREATE ROLE atlas_backup_readonly NOLOGIN NOINHERIT;
-- Seule la connexion serveur peut prendre ce rôle ; aucune attribution à l’API REST.
GRANT atlas_backup_readonly TO postgres;
CREATE SCHEMA atlas_backup_auth;
REVOKE ALL ON SCHEMA atlas_backup_auth FROM PUBLIC;
GRANT USAGE ON SCHEMA atlas_backup_auth TO supabase_auth_admin;
GRANT USAGE ON SCHEMA public, auth TO atlas_backup_readonly;
GRANT EXECUTE ON FUNCTION auth.uid() TO atlas_backup_readonly;

DO $install$
DECLARE
  uid uuid := 'REMPLACER_UUID_SUPABASE_AUTH';
  email_admin text := 'REMPLACER_EMAIL_ADMIN_APPLICATION';
  admin_id text;
  agence text;
  item record;
  oid_table regclass;
  colonnes text;
  predicate text;
BEGIN
  SELECT a.id, a.agency INTO STRICT admin_id, agence FROM public."User" a
  JOIN auth.users u ON lower(u.email) = lower(a.email)
  WHERE u.id = uid AND u.email_confirmed_at IS NOT NULL
    AND lower(a.email) = lower(trim(email_admin)) AND a.active AND a.role = 'admin'
    AND nullif(trim(a.agency), '') IS NOT NULL;
  IF pg_has_role('authenticator','atlas_backup_readonly','MEMBER') OR EXISTS (
    SELECT FROM pg_auth_members WHERE member = 'atlas_backup_readonly'::regrole
  ) THEN RAISE EXCEPTION 'Le rôle de sauvegarde doit être isolé.'; END IF;
  -- Le hook ne lit aucune table et laisse les autres utilisateurs inchangés.
  EXECUTE format($ddl$
    CREATE FUNCTION atlas_backup_auth.issue_token(event jsonb)
    RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS %L
  $ddl$, format($body$
    SELECT CASE WHEN event->>'user_id' = %L THEN
      jsonb_set(event, '{claims}', (event->'claims') || jsonb_build_object(
        'role', 'atlas_backup_readonly', 'atlas_admin_id', %L::text, 'atlas_agency', %L::text))
      ELSE event END
  $body$, uid::text, admin_id, agence));
  REVOKE ALL ON FUNCTION atlas_backup_auth.issue_token(jsonb) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ON FUNCTION atlas_backup_auth.issue_token(jsonb) TO supabase_auth_admin;

  FOR item IN SELECT * FROM (VALUES
    ('AgencySettings', 'id name address city phone email ice ifNumber patente rc tvaRate updatedAt', false, true),
    ('TasrihDeclaration', 'id infractionId status preparedAt preparedData declaredAt reference notes proofDocumentId declaredById createdAt updatedAt', false, true),
    ('TasrihPreDeclaration', 'id reservationId vehicleId clientId periodStart periodEnd status rejectionReason externalRef snapshot createdById createdAt updatedAt', false, true),
    ('TasrihStatusHistory', 'id declarationId fromStatus toStatus note userId userName createdAt', false, true),
    ('TasrihSettings', 'id portalUrl contactEmail attentionWindowHours driverDeclarationMaxMb documentRetentionDays maxFileMb maxBundleMb preDeclarationDocNote updatedAt', false, true),
    ('TasrihDocument', 'id kind identityType mimeType sizeBytes sha256 version replacesId originalName infractionId preDeclarationId reservationId clientId uploadedById createdAt deletedAt', false, true),
    ('assureurs', 'id agency_id nom nom_ar code telephone email adresse actif created_at updated_at', true, true),
    ('polices_assurance', 'id agency_id vehicle_id assureur_id numero_police date_debut date_fin franchise garanties actif created_at updated_at', true, true),
    ('sinistres', 'id agency_id reference vehicle_id reservation_id client_id conducteur_nom conducteur_cin date_heure ville adresse latitude longitude type responsabilite blesses pv_police pv_numero pv_autorite constat_amiable description assureur_id police_assurance_id numero_police numero_dossier_assureur franchise montant_estime montant_indemnise montant_charge_client statut date_declaration canal_declaration declaration_circonstances declaration_pieces declaration_etape declaration_message accuse_reception constat_amiable_data constat_signe_le immobilisation_debut immobilisation_fin_prevue immobilisation_fin_reelle created_by created_at updated_at', true, true),
    ('sinistre_parties', 'id agency_id sinistre_id type_partie nom cin telephone adresse vehicle_immatriculation assureur numero_police observations created_at', true, true),
    ('sinistre_documents', 'id agency_id sinistre_id type_document nom_fichier mime_type taille_octets vue_photo sha256 taille_originale_octets largeur_px hauteur_px uploaded_by created_at', true, true),
    ('sinistre_historique', 'id agency_id sinistre_id statut action commentaire actor_id created_at', true, true),
    ('TasrihPlateLetterMap', 'id latinLetter arabicLetter createdAt updatedAt', false, true),
    ('User', 'id email name role active agency lastLoginAt createdAt updatedAt', false, false),
    ('VehicleCategory', 'id name description basePriceDay price3to6Days price7plusDays icon createdAt updatedAt', false, false),
    ('Vehicle', 'id plate brand model year color vin categoryId fuelType transmission seats doors mileage status priceDay price3to6Days price7plusDays carteGriseExpiry insuranceExpiry technicalInspection vignetteExpiry hasAdBlue lastAdBlueFillMileage nextAdBlueMileage adBlueIntervalKm purchaseDate purchasePrice plateNumber plateLetterAr plateWilaya tasrihContractType firstRegistrationDate mutationDate tasrihPurchaseDate contractStart contractEnd tasrihVehicleStatus tasrihRejectReason createdAt updatedAt', false, false),
    ('VehicleExpense', 'id vehicleId type title description amountHT tvaAmount amountTTC expenseDate vendor createdAt updatedAt', false, false),
    ('Client', 'id type firstName lastName companyName cin passportNumber licenseNumber licenseIssueDate licenseExpiryDate licenseCountry phone email address city nationality kycStatus blacklisted blacklistReason notes createdAt updatedAt', false, false),
    ('Reservation', 'id reference vehicleId clientId startDate endDate actualStartDate actualEndDate dailyPriceHT days subtotalHT tvaRate tvaAmount totalTTC depositAmount startMileage endMileage mileageLimit status paymentMethod paymentStatus paidAmount checkoutNotes checkinNotes options secondDriver signedAt ownerSignedAt createdAt updatedAt', false, false),
    ('RentalPaymentHistory', 'id vehicleId reservationId reference amount occurredAt createdAt', false, false),
    ('VehicleCredit', 'id vehicleId totalAmount monthlyAmount firstDueDate createdAt updatedAt', false, false),
    ('VehicleCreditPayment', 'id creditId amount paidDate createdAt', false, false),
    ('Inspection', 'id reservationId type mileage fuelLevel checklist damages notes inspectedBy inspectedAt createdAt updatedAt', false, false),
    ('MaintenanceRecord', 'id vehicleId type title description scheduledDate completedDate status costHT providerName mileageAtService createdAt updatedAt', false, false),
    ('Invoice', 'id number reservationId clientId clientName clientCin clientPhone clientEmail clientAddress clientCity clientCompany clientIce vehicleLabel startDate endDate days lines subtotalHT tvaRate tvaAmount totalTTC paymentStatus paymentMethod paidAmount paidAt depositAmount depositStatus status notes issueDate dueDate createdAt updatedAt', false, false),
    ('Infraction', 'id reference status type description offenseDate offenseLocation amount amountPaid paymentMethod paidAt paymentReference dueDate notes vehicleId driverClientId reservationId createdAt updatedAt', false, false),
    ('InfractionDocument', 'id infractionId type name uploadedById createdAt', false, false)
  ) AS tables(nom, champs, par_agence, rls)
  LOOP
    oid_table := to_regclass(format('public.%I', item.nom));
    IF oid_table IS NULL OR (SELECT relrowsecurity FROM pg_class WHERE oid = oid_table) <> item.rls
    THEN RAISE EXCEPTION 'Table absente ou configuration RLS inattendue : %', item.nom; END IF;
    SELECT string_agg(quote_ident(c), ', ') INTO colonnes FROM unnest(string_to_array(item.champs, ' ')) AS c;
    EXECUTE format('GRANT SELECT (%s) ON %s TO atlas_backup_readonly', colonnes, oid_table);
    IF EXISTS (SELECT FROM pg_attribute a WHERE a.attrelid = oid_table AND a.attnum > 0 AND NOT a.attisdropped
      AND NOT (a.attname::text = ANY(string_to_array(item.champs, ' ')))
      AND has_column_privilege('atlas_backup_readonly', oid_table, a.attnum, 'SELECT'))
    THEN RAISE EXCEPTION 'Colonne non prévue accessible : %', item.nom; END IF;
    IF item.rls THEN
      IF EXISTS (SELECT FROM pg_policy p WHERE p.polrelid = oid_table AND p.polcmd IN ('r','*')
        AND (0::oid = ANY(p.polroles) OR 'atlas_backup_readonly'::regrole::oid = ANY(p.polroles)))
      THEN RAISE EXCEPTION 'Autre règle applicable à la sauvegarde : %', item.nom; END IF;
      predicate := format('(auth.uid() = %L::uuid) AND EXISTS (SELECT 1 FROM public."User" u WHERE u.id = %L AND u.active = true AND u.role = %L%s)',
        uid, admin_id, 'admin', CASE WHEN item.par_agence THEN ' AND u.agency = agency_id' ELSE '' END);
      -- Ne pas remplacer une politique déjà installée.
      EXECUTE format('CREATE POLICY atlas_backup_verified ON %s FOR SELECT TO atlas_backup_readonly USING (%s)', oid_table, predicate);
    END IF;
  END LOOP;
  IF EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','f') AND
    (has_any_column_privilege('atlas_backup_readonly', c.oid, 'INSERT, UPDATE')
     OR has_table_privilege('atlas_backup_readonly', c.oid, 'DELETE, TRUNCATE, TRIGGER')))
  THEN RAISE EXCEPTION 'Droits d’écriture préexistants via PUBLIC : installation annulée.'; END IF;
END
$install$;
COMMIT;
