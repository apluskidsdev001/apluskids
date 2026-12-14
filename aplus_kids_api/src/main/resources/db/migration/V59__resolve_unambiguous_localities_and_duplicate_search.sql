CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX directory_people_name_search ON directory_people USING gin(lower(full_name) gin_trgm_ops);
CREATE INDEX directory_places_name_search ON directory_places USING gin(lower(name) gin_trgm_ops);

-- Administrative place names are matched only in an explicitly stated Sri Lankan
-- province. A name spanning more than one district remains unresolved.
CREATE VIEW directory_unique_locality_district AS
SELECT lower(trim(p.name)) name,d.province_code,min(p.district_code) district_code
FROM directory_places p JOIN directory_areas d ON d.code=p.district_code
GROUP BY lower(trim(p.name)),d.province_code HAVING count(DISTINCT p.district_code)=1;

CREATE OR REPLACE VIEW directory_resolved_feed AS
SELECT f.*,coalesce(d.code,t.district_code) resolved_district,coalesce(d.province_code,p.code) resolved_province,
       CASE WHEN d.code IS NOT NULL THEN 'LK' ELSE nullif(f.country_code,'') END resolved_country,
       CASE WHEN d.code IS NOT NULL OR p.code IS NOT NULL THEN 'DERIVED' WHEN coalesce(f.district,'')<>'' THEN 'INVALID' ELSE 'UNKNOWN' END resolved_status
FROM directory_source_feed f
LEFT JOIN directory_areas d ON d.kind='DISTRICT' AND lower(d.name)=lower(trim(f.district))
LEFT JOIN directory_areas p ON p.kind='PROVINCE' AND lower(p.name)=lower(trim(f.province)) AND f.country_code='LK'
LEFT JOIN directory_unique_locality_district t ON f.country_code='LK' AND t.province_code=p.code AND t.name=lower(trim(f.hometown));

UPDATE directory_people r SET district_code=t.district_code
FROM directory_unique_locality_district t
WHERE NOT r.edited AND r.country_code='LK' AND r.district_code IS NULL AND r.province_code=t.province_code AND lower(trim(r.hometown))=t.name;
