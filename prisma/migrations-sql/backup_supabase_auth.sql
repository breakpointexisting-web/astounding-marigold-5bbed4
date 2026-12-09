-- Sauvegarde Excel : accès SELECT pour une seule identité Supabase Auth.
-- Remplacer le texte entre guillemets par l'UUID de Authentication → Users.
-- Aucun mot de passe, JWT ou clé ne doit figurer dans ce script.
BEGIN;

DO $backup$
DECLARE
  auth_user_id text := 'REMPLACER_UUID_SUPABASE_AUTH';
  app_admin_email text := 'REMPLACER_EMAIL_ADMIN_APPLICATION';
  app_admin_id text;
  app_admin_agency text;
  item record;
  object_id oid;
  col text;
  predicate text;
BEGIN
  IF auth_user_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'Remplacez REMPLACER_UUID_SUPABASE_AUTH par l’identifiant UUID du compte Supabase Authentication.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = auth_user_id::uuid AND email_confirmed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Le compte Supabase Authentication indiqué doit exister et avoir un email confirmé.';
  END IF;
  SELECT id, agency INTO STRICT app_admin_id, app_admin_agency FROM public."User"
  WHERE email = lower(trim(app_admin_email)) AND active = true AND role = 'admin';
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = auth_user_id::uuid AND raw_app_meta_data->>'agency' = app_admin_agency) THEN
    RAISE EXCEPTION 'L’agence dans app_metadata du compte Supabase doit correspondre à celle de l’admin dans l’application.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public."User"'::regclass AND relrowsecurity) THEN
    RAISE EXCEPTION 'La table User est protégée par RLS ; une vérification supplémentaire est nécessaire.';
  END IF;
  FOREACH col IN ARRAY ARRAY['id', 'active', 'role'] LOOP
    IF NOT pg_catalog.has_column_privilege('authenticated', 'public."User"'::regclass, col, 'SELECT') THEN
      RAISE EXCEPTION 'Le rôle authenticated ne peut pas lire la colonne User.% ; aucun droit n’a été modifié.', col;
    END IF;
  END LOOP;
  FOR item IN SELECT * FROM (VALUES
    ('AgencySettings', 'id name address city phone email ice ifNumber patente rc tvaRate updatedAt', false),
    ('TasrihDeclaration', 'id infractionId status preparedAt preparedData declaredAt reference notes proofDocumentId declaredById createdAt updatedAt', false),
    ('TasrihPreDeclaration', 'id reservationId vehicleId clientId periodStart periodEnd status rejectionReason externalRef snapshot createdById createdAt updatedAt', false),
    ('TasrihStatusHistory', 'id declarationId fromStatus toStatus note userId userName createdAt', false),
    ('TasrihSettings', 'id portalUrl contactEmail attentionWindowHours driverDeclarationMaxMb documentRetentionDays maxFileMb maxBundleMb preDeclarationDocNote updatedAt', false),
    ('TasrihDocument', 'id kind identityType mimeType sizeBytes sha256 version replacesId originalName infractionId preDeclarationId reservationId clientId uploadedById createdAt deletedAt', false),
    ('assureurs', 'id agency_id nom nom_ar code telephone email adresse actif created_at updated_at', true),
    ('polices_assurance', 'id agency_id vehicle_id assureur_id numero_police date_debut date_fin franchise garanties actif created_at updated_at', true),
    ('sinistres', 'id agency_id reference vehicle_id reservation_id client_id conducteur_nom conducteur_cin date_heure ville adresse latitude longitude type responsabilite blesses pv_police pv_numero pv_autorite constat_amiable description assureur_id police_assurance_id numero_police numero_dossier_assureur franchise montant_estime montant_indemnise montant_charge_client statut date_declaration canal_declaration declaration_circonstances declaration_pieces declaration_etape declaration_message accuse_reception constat_amiable_data constat_signe_le immobilisation_debut immobilisation_fin_prevue immobilisation_fin_reelle created_by created_at updated_at', true),
    ('sinistre_parties', 'id agency_id sinistre_id type_partie nom cin telephone adresse vehicle_immatriculation assureur numero_police observations created_at', true),
    ('sinistre_documents', 'id agency_id sinistre_id type_document nom_fichier mime_type taille_octets vue_photo sha256 taille_originale_octets largeur_px hauteur_px uploaded_by created_at', true),
    ('sinistre_historique', 'id agency_id sinistre_id statut action commentaire actor_id created_at', true),
    ('TasrihPlateLetterMap', 'id latinLetter arabicLetter createdAt updatedAt', false)
  ) AS tables(table_name, column_names, agency_scoped)
  LOOP
    object_id := pg_catalog.to_regclass(format('public.%I', item.table_name));
    IF object_id IS NULL OR NOT (SELECT relrowsecurity FROM pg_catalog.pg_class WHERE oid = object_id) THEN
      RAISE EXCEPTION 'Table manquante ou RLS inactive : %.', item.table_name;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid = object_id AND polcmd IN ('r', '*') AND NOT polpermissive) THEN
      RAISE EXCEPTION 'Une politique restrictive SELECT existe sur % ; vérifier son impact avant installation.', item.table_name;
    END IF;
    IF NOT item.agency_scoped AND EXISTS (
      SELECT 1 FROM pg_catalog.pg_policy WHERE polrelid = object_id
        AND polcmd IN ('r', '*') AND polname <> 'atlas_backup_verified'
    ) THEN
      RAISE EXCEPTION 'Une autre politique de lecture existe sur % ; vérifier ses autorisations avant installation.', item.table_name;
    END IF;
    IF NOT item.agency_scoped AND EXISTS (
      SELECT 1 FROM pg_catalog.pg_attribute a
      WHERE a.attrelid = object_id AND a.attnum > 0 AND NOT a.attisdropped
        AND NOT (a.attname::text = ANY(string_to_array(item.column_names, ' ')))
        AND pg_catalog.has_column_privilege('authenticated', object_id, a.attnum, 'SELECT')
    ) THEN
      RAISE EXCEPTION 'Les permissions authenticated permettraient aussi la lecture de colonnes exclues sur % ; aucun droit n’a été modifié.', item.table_name;
    END IF;
    FOREACH col IN ARRAY string_to_array(item.column_names, ' ') LOOP
      IF NOT pg_catalog.has_column_privilege('authenticated', object_id, col, 'SELECT') THEN
        RAISE EXCEPTION 'Le rôle authenticated n’a pas la permission SELECT pour %.% ; aucune permission n’a été modifiée.', item.table_name, col;
      END IF;
    END LOOP;
    predicate := format('(auth.uid() = %L::uuid) AND EXISTS (SELECT 1 FROM public.%I u WHERE u.%I = %L AND u.%I = true AND u.%I = %L)', auth_user_id, 'User', 'id', app_admin_id, 'active', 'role', 'admin');
    IF item.agency_scoped THEN
      predicate := predicate || ' AND (agency_id = public.current_agency())';
    END IF;
    EXECUTE format('DROP POLICY IF EXISTS atlas_backup_verified ON public.%I', item.table_name);
    EXECUTE format('CREATE POLICY atlas_backup_verified ON public.%I FOR SELECT TO authenticated USING (%s)', item.table_name, predicate);
  END LOOP;
END
$backup$;

COMMIT;
