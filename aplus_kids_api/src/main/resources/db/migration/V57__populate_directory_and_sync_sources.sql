CREATE VIEW directory_source_feed AS
SELECT 'IMPORTED'::text source_type,r.public_id source_id,r.full_name,r.birth_date,r.birth_month,r.birth_day,r.recorded_age,r.address,
       NULL::text country_code,NULL::text province,r.district,NULL::text hometown,c.phone_e164,NULL::text email,
       NULL::text account_type,NULL::uuid account_id, r.source_fingerprint observed_version,
       to_jsonb(r)-'id'-'contact_id'||jsonb_build_object('phone',c.phone_e164) original,r.created_at, false archived
FROM imported_child_records r LEFT JOIN imported_contacts c ON c.id=r.contact_id
UNION ALL
SELECT 'REGISTERED',c.public_id,c.full_name,c.date_of_birth,extract(month FROM c.date_of_birth)::int,extract(day FROM c.date_of_birth)::int,NULL,c.address,
       c.country_code::text,c.province,NULL,c.hometown,u.phone_e164,u.email,'REGISTERED',u.public_id,
       md5(concat_ws('|',c.version,c.full_name,c.date_of_birth,c.address,c.country_code,c.province,c.hometown,c.deleted_at,u.phone_e164,u.email)),
       jsonb_build_object('full_name',c.full_name,'birth_date',c.date_of_birth,'country_code',c.country_code,'province',c.province,'hometown',c.hometown,'address',c.address,'phone',u.phone_e164,'email',u.email,'source_version',c.version),c.created_at,c.deleted_at IS NOT NULL
FROM child_profiles c JOIN users u ON u.id=c.user_id
UNION ALL
SELECT 'GUEST',c.public_id,c.child_name,c.date_of_birth,extract(month FROM c.date_of_birth)::int,extract(day FROM c.date_of_birth)::int,NULL,NULL,
       g.country_code::text,c.province,NULL,c.hometown,g.phone_e164,g.email,'GUEST',g.public_id,
       md5(concat_ws('|',c.version,c.child_name,c.date_of_birth,c.province,c.hometown,c.merged_at,g.phone_e164,g.email,g.deleted_at)),
       jsonb_build_object('full_name',c.child_name,'birth_date',c.date_of_birth,'country_code',g.country_code,'province',c.province,'hometown',c.hometown,'phone',g.phone_e164,'email',g.email,'source_version',c.version),c.created_at,c.merged_at IS NOT NULL OR g.deleted_at IS NOT NULL
FROM kids_champ_guest_participants c JOIN kids_champ_guest_contacts g ON g.id=c.guest_contact_id
UNION ALL
SELECT 'BIRTHDAY',b.id,b.child_name,NULL,b.birthday_month,b.birthday_day,b.recorded_age,NULL,NULL,NULL,NULL,b.hometown,
       directory_normal_phone(b.phone_one),NULL,NULL,NULL,b.status,
       jsonb_build_object('full_name',b.child_name,'birth_month',b.birthday_month,'birth_day',b.birthday_day,'recorded_age',b.recorded_age,'hometown',b.hometown,'phone',b.phone_one,'second_phone',b.phone_two),b.submitted_at,false
FROM birthday_requests b;

CREATE VIEW directory_resolved_feed AS
SELECT f.*,d.code resolved_district,coalesce(d.province_code,p.code) resolved_province,
       CASE WHEN d.code IS NOT NULL THEN 'LK' ELSE nullif(f.country_code,'') END resolved_country,
       CASE WHEN d.code IS NOT NULL OR p.code IS NOT NULL THEN 'DERIVED' WHEN coalesce(f.district,'')<>'' THEN 'INVALID' ELSE 'UNKNOWN' END resolved_status
FROM directory_source_feed f
LEFT JOIN directory_areas d ON d.kind='DISTRICT' AND lower(d.name)=lower(trim(f.district))
LEFT JOIN directory_areas p ON p.kind='PROVINCE' AND lower(p.name)=lower(trim(f.province)) AND f.country_code='LK';

INSERT INTO directory_people(id,full_name,birth_date,birth_month,birth_day,recorded_age,address,country_code,province_code,district_code,hometown,original_district,location_status,state,created_at)
SELECT source_id,coalesce(full_name,''),birth_date,birth_month,birth_day,recorded_age,address,resolved_country,resolved_province,resolved_district,hometown,district,resolved_status,
       CASE WHEN archived THEN 'ARCHIVED' ELSE 'ACTIVE' END,created_at FROM directory_resolved_feed;
INSERT INTO directory_sources(source_type,source_id,person_id,account_type,account_id,original,observed_version)
SELECT source_type,source_id,source_id,account_type,account_id,original,observed_version FROM directory_source_feed;
INSERT INTO directory_methods(person_id,kind,value,original)
SELECT source_id,'PHONE',phone_e164,phone_e164 FROM directory_source_feed WHERE phone_e164 IS NOT NULL AND phone_e164<>'';
INSERT INTO directory_methods(person_id,kind,value,original)
SELECT source_id,'EMAIL',lower(email),email FROM directory_source_feed WHERE email IS NOT NULL AND email<>'';

CREATE FUNCTION directory_sync_source(kind TEXT,ref UUID) RETURNS void LANGUAGE plpgsql AS $$
DECLARE f record; linked UUID; changed BOOLEAN; work_edited BOOLEAN;
BEGIN
  IF EXISTS(SELECT 1 FROM directory_erasure_tombstones WHERE source_type=kind AND source_id=ref) THEN RETURN; END IF;
  SELECT * INTO f FROM directory_resolved_feed WHERE source_type=kind AND source_id=ref;
  IF NOT FOUND THEN
    SELECT person_id INTO linked FROM directory_sources WHERE source_type=kind AND source_id=ref;
    DELETE FROM directory_sources WHERE source_type=kind AND source_id=ref;
    IF linked IS NOT NULL AND NOT EXISTS(SELECT 1 FROM directory_sources WHERE person_id=linked) THEN
      UPDATE directory_people SET state='ARCHIVED',version=version+1,updated_at=now() WHERE id=linked AND state='ACTIVE';
    END IF;
    RETURN;
  END IF;
  SELECT person_id,observed_version<>f.observed_version INTO linked,changed FROM directory_sources WHERE source_type=kind AND source_id=ref;
  IF linked IS NULL THEN
    linked:=ref;
    INSERT INTO directory_people(id,full_name,birth_date,birth_month,birth_day,recorded_age,address,country_code,province_code,district_code,hometown,original_district,location_status,state)
    VALUES(linked,coalesce(f.full_name,''),f.birth_date,f.birth_month,f.birth_day,f.recorded_age,f.address,f.resolved_country,f.resolved_province,f.resolved_district,f.hometown,f.district,f.resolved_status,CASE WHEN f.archived THEN 'ARCHIVED' ELSE 'ACTIVE' END);
    INSERT INTO directory_sources(source_type,source_id,person_id,account_type,account_id,original,observed_version) VALUES(kind,ref,linked,f.account_type,f.account_id,f.original,f.observed_version);
    changed:=true;
  ELSIF changed THEN
    UPDATE directory_sources SET original=f.original,observed_version=f.observed_version,account_type=f.account_type,account_id=f.account_id WHERE source_type=kind AND source_id=ref;
    SELECT edited INTO work_edited FROM directory_people WHERE id=linked FOR UPDATE;
    IF NOT work_edited THEN
      UPDATE directory_people SET full_name=coalesce(f.full_name,''),birth_date=f.birth_date,birth_month=f.birth_month,birth_day=f.birth_day,address=f.address,
        country_code=f.resolved_country,province_code=f.resolved_province,district_code=f.resolved_district,hometown=f.hometown,location_status=f.resolved_status WHERE id=linked;
    END IF;
    UPDATE directory_people SET version=version+1,updated_at=now() WHERE id=linked;
  END IF;
  IF changed AND NOT coalesce((SELECT edited FROM directory_people WHERE id=linked),false) THEN
    DELETE FROM directory_methods WHERE person_id=linked;
    IF nullif(f.phone_e164,'') IS NOT NULL THEN INSERT INTO directory_methods VALUES(linked,'PHONE',f.phone_e164,f.phone_e164,false) ON CONFLICT DO NOTHING; END IF;
    IF nullif(f.email,'') IS NOT NULL THEN INSERT INTO directory_methods VALUES(linked,'EMAIL',lower(f.email),f.email,false) ON CONFLICT DO NOTHING; END IF;
  END IF;
END $$;
CREATE FUNCTION directory_source_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN PERFORM directory_sync_source(TG_ARGV[0],OLD.public_id); RETURN OLD; END IF;
  PERFORM directory_sync_source(TG_ARGV[0],NEW.public_id); RETURN NEW;
END $$;
CREATE TRIGGER directory_import_sync AFTER INSERT OR UPDATE OR DELETE ON imported_child_records FOR EACH ROW EXECUTE FUNCTION directory_source_trigger('IMPORTED');
CREATE TRIGGER directory_child_sync AFTER INSERT OR UPDATE OR DELETE ON child_profiles FOR EACH ROW EXECUTE FUNCTION directory_source_trigger('REGISTERED');
CREATE TRIGGER directory_guest_sync AFTER INSERT OR UPDATE OR DELETE ON kids_champ_guest_participants FOR EACH ROW EXECUTE FUNCTION directory_source_trigger('GUEST');
CREATE FUNCTION directory_contact_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ref UUID;
BEGIN
  IF TG_TABLE_NAME='users' THEN
    FOR ref IN SELECT public_id FROM child_profiles WHERE user_id=NEW.id LOOP PERFORM directory_sync_source('REGISTERED',ref); END LOOP;
  ELSE
    FOR ref IN SELECT public_id FROM kids_champ_guest_participants WHERE guest_contact_id=NEW.id LOOP PERFORM directory_sync_source('GUEST',ref); END LOOP;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER directory_user_contact_sync AFTER UPDATE OF phone_e164,email ON users FOR EACH ROW EXECUTE FUNCTION directory_contact_trigger();
CREATE TRIGGER directory_guest_contact_sync AFTER UPDATE OF phone_e164,email,deleted_at ON kids_champ_guest_contacts FOR EACH ROW EXECUTE FUNCTION directory_contact_trigger();
CREATE FUNCTION directory_birthday_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN PERFORM directory_sync_source('BIRTHDAY',OLD.id); RETURN OLD; END IF;
  PERFORM directory_sync_source('BIRTHDAY',NEW.id); RETURN NEW;
END $$;
CREATE TRIGGER directory_birthday_sync AFTER INSERT OR UPDATE OR DELETE ON birthday_requests FOR EACH ROW EXECUTE FUNCTION directory_birthday_trigger();

CREATE VIEW directory_activities AS
SELECT l.person_id,'KIDS_CHAMP'::text activity_type,s.public_id event_id,s.submitted_at occurred_at,s.review_status::text status,s.tracking_code reference
FROM kids_champ_submissions s
LEFT JOIN child_profiles c ON c.id=s.child_profile_id
LEFT JOIN kids_champ_guest_participants g ON g.id=s.guest_participant_id
JOIN directory_sources l ON (l.source_type='REGISTERED' AND l.source_id=c.public_id) OR (l.source_type='GUEST' AND l.source_id=g.public_id)
WHERE s.deleted_at IS NULL
UNION ALL
SELECT l.person_id,'BIRTHDAY',b.id,b.submitted_at,b.status,b.id::text
FROM birthday_requests b JOIN directory_sources l ON l.source_type='BIRTHDAY' AND l.source_id=b.id;

-- Touch identity versions when linked engagement changes: pending merges/undo must be reviewed again.
CREATE FUNCTION directory_activity_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE directory_people SET version=version+1,updated_at=now() WHERE id IN (
    SELECT l.person_id FROM directory_sources l
    LEFT JOIN child_profiles c ON l.source_type='REGISTERED' AND c.public_id=l.source_id
    LEFT JOIN kids_champ_guest_participants g ON l.source_type='GUEST' AND g.public_id=l.source_id
    WHERE c.id IN (CASE WHEN TG_OP<>'INSERT' THEN OLD.child_profile_id END,CASE WHEN TG_OP<>'DELETE' THEN NEW.child_profile_id END)
       OR g.id IN (CASE WHEN TG_OP<>'INSERT' THEN OLD.guest_participant_id END,CASE WHEN TG_OP<>'DELETE' THEN NEW.guest_participant_id END)
  );
  RETURN NULL;
END $$;
CREATE TRIGGER directory_activity_sync AFTER INSERT OR UPDATE OR DELETE ON kids_champ_submissions FOR EACH ROW EXECUTE FUNCTION directory_activity_trigger();
