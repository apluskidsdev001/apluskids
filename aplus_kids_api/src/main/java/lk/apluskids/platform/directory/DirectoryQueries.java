package lk.apluskids.platform.directory;

import java.time.LocalDate;
import java.util.*;
import org.springframework.stereotype.Service;
import static lk.apluskids.platform.directory.DirectorySupport.*;

@Service
public class DirectoryQueries {
    final DirectorySupport db;
    public DirectoryQueries(DirectorySupport db){this.db=db;}
    static final String SELECT="""
        SELECT r.*,p.name province,d.name district,
          (SELECT coalesce(jsonb_agg(jsonb_build_object('kind',m.kind,'value',m.value,'verified',m.verified) ORDER BY m.kind,m.value),'[]') FROM directory_methods m WHERE m.person_id=r.id) methods,
          (SELECT coalesce(jsonb_agg(DISTINCT s.source_type),'[]') FROM directory_sources s WHERE s.person_id=r.id) sources,
          (SELECT count(*) FROM directory_activities a WHERE a.person_id=r.id) activity_count,
          (SELECT max(a.occurred_at) FROM directory_activities a WHERE a.person_id=r.id) last_activity,
          extract(year FROM age((now() AT TIME ZONE 'Asia/Colombo')::date,r.birth_date))::int current_age
        FROM directory_people r LEFT JOIN directory_areas p ON p.code=r.province_code LEFT JOIN directory_areas d ON d.code=r.district_code
        """;
    public Map<String,Object> records(Map<String,Object> request) {
        var filters=DirectoryFilters.from(object(request.get("filters")));
        int page=integer(request,"page",0,0,1000000),size=integer(request,"size",50,1,100);
        long total=db.count("SELECT count(*) FROM directory_people r"+filters.sql(),filters.args().toArray());
        var args=new ArrayList<>(filters.args()); args.add(size);args.add((long)page*size);
        return Map.of("records",db.rows(SELECT+filters.sql()+" ORDER BY "+filters.order()+" LIMIT ? OFFSET ?",args.toArray()),"total",total,"page",page,"size",size,"asOf",filters.today().toString());
    }
    public Map<String,Object> detail(UUID id) {
        Map<String,Object> result=new LinkedHashMap<>(db.one(SELECT+" WHERE r.id=? AND r.state<>'ERASED'",id));
        result.put("sourceDetails",db.rows("SELECT * FROM directory_sources WHERE person_id=? ORDER BY source_type,source_id",id));
        result.put("history",db.rows("SELECT h.id,h.action,h.reason,h.before_data,h.after_data,h.created_at,u.account_holder_name actor FROM directory_revisions h LEFT JOIN users u ON u.public_id=h.actor_id WHERE h.person_id=? ORDER BY h.id DESC LIMIT 50",id));
        result.put("activities",db.rows("SELECT * FROM directory_activities WHERE person_id=? ORDER BY occurred_at DESC LIMIT 100",id));
        result.put("sourceRows",sourceRows(id,0));
        result.put("locationSuggestions",db.rows("""
            SELECT DISTINCT a.code,a.name,a.province_code,'District found in original phone column' reason
            FROM directory_sources s JOIN imported_child_records i ON s.source_type='IMPORTED' AND i.public_id=s.source_id
            JOIN directory_areas a ON a.kind='DISTRICT' AND lower(a.name)=lower(trim(i.raw_phone)) WHERE s.person_id=?
            UNION SELECT a.code,a.name,a.province_code,'Recognized spelling: Monaragala / Moneragala' FROM directory_people r
            JOIN directory_areas a ON a.kind='DISTRICT' AND a.name='Moneragala' WHERE r.id=? AND lower(trim(r.original_district))='monaragala'
            """,id,id));
        return result;
    }
    public Map<String,Object> sourceRows(UUID id,int page){
        if(page<0||page>10000)throw invalid("Invalid source page.");
        String from=" FROM directory_sources s JOIN imported_child_records i ON s.source_type='IMPORTED' AND i.public_id=s.source_id JOIN legacy_contact_import_rows x ON x.record_id=i.id WHERE s.person_id=?";
        return Map.of("total",db.count("SELECT count(*)"+from,id),"rows",db.rows("SELECT x.sheet_name,x.row_number,x.raw_cells"+from+" ORDER BY x.sheet_name,x.row_number LIMIT 30 OFFSET ?",id,page*30),"page",page);
    }
    public Map<String,Object> metadata(Actor actor){
        Map<String,Object> result=new LinkedHashMap<>();
        result.put("actor",actor);
        result.put("provinces",db.rows("SELECT code,name FROM directory_areas WHERE kind='PROVINCE' ORDER BY name"));
        result.put("districts",db.rows("SELECT code,name,province_code FROM directory_areas WHERE kind='DISTRICT' ORDER BY name"));
        result.put("countries",db.rows("SELECT country_code code,count(*) count FROM directory_people WHERE country_code IS NOT NULL AND state='ACTIVE' GROUP BY country_code ORDER BY country_code"));
        result.put("sheets",db.rows("SELECT DISTINCT sheet_name name FROM legacy_contact_import_rows WHERE row_kind='CONTACT' ORDER BY sheet_name"));
        result.put("import",db.one("SELECT coalesce(sum(contact_row_count),0) source_rows,coalesce(sum(duplicate_row_count),0) repeated_rows FROM legacy_contact_imports"));
        result.put("locationSources",db.rows("SELECT * FROM directory_location_sources"));
        result.put("savedViews",db.rows("SELECT * FROM directory_saved_views WHERE user_id=? ORDER BY name",actor.id()));
        return result;
    }
    public List<Map<String,Object>> places(String search,String district,String province){
        if(search==null||search.trim().length()<2)return List.of();
        if(search.length()>100)throw invalid("Place searches are limited to 100 characters.");
        String value="%"+search.trim().toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        var args=new ArrayList<Object>();args.add(value);args.add(value);
        String extra="";
        if(district!=null&&!district.isBlank()){extra+=" AND p.district_code=?";args.add(district);}
        if(province!=null&&!province.isBlank()){extra+=" AND d.province_code=?";args.add(province);}
        return db.rows("""
            SELECT p.id,p.name,p.kind,p.area_code,p.district_code,d.name district,d.province_code,a.name province
            FROM directory_places p JOIN directory_areas d ON d.code=p.district_code JOIN directory_areas a ON a.code=d.province_code
            WHERE (lower(p.name) LIKE ? ESCAPE '!' OR EXISTS(SELECT 1 FROM directory_location_aliases x WHERE x.place_id=p.id AND lower(x.alias) LIKE ? ESCAPE '!'))
            """+extra+" ORDER BY length(p.name),p.name,d.name LIMIT 40",args.toArray());
    }
    public Map<String,Object> analytics(Map<String,Object> filters){
        var f=DirectoryFilters.from(filters); var args=f.args().toArray(); String from=" FROM directory_people r"+f.sql();
        var result=new LinkedHashMap<String,Object>();
        result.put("summary",db.one("SELECT count(*) records,count(*) FILTER(WHERE birth_date IS NULL) unknown_age,count(*) FILTER(WHERE country_code IS NULL OR (country_code='LK' AND province_code IS NULL)) unknown_location,count(*) FILTER(WHERE country_code IS NOT NULL AND country_code<>'LK') outside_sri_lanka,count(*) FILTER(WHERE province_code IS NOT NULL AND country_code='LK') mapped_province,count(*) FILTER(WHERE district_code IS NOT NULL AND country_code='LK') mapped_district"+from,args));
        result.put("provinces",db.rows("SELECT r.province_code code,max(a.name) name,count(*) count FROM directory_people r LEFT JOIN directory_areas a ON a.code=r.province_code"+f.sql()+" AND r.country_code='LK' AND r.province_code IS NOT NULL GROUP BY r.province_code ORDER BY count DESC",args));
        result.put("districts",db.rows("SELECT r.district_code code,max(a.name) name,count(*) count FROM directory_people r LEFT JOIN directory_areas a ON a.code=r.district_code"+f.sql()+" AND r.country_code='LK' AND r.district_code IS NOT NULL GROUP BY r.district_code ORDER BY count DESC",args));
        result.put("hometowns",db.rows("SELECT r.hometown name,r.district_code code,count(*) count"+from+" AND nullif(r.hometown,'') IS NOT NULL GROUP BY r.hometown,r.district_code ORDER BY count DESC LIMIT 20",args));
        result.put("birthdays",db.rows("SELECT coalesce(r.birth_month,0)::text name,count(*) count"+from+" GROUP BY r.birth_month ORDER BY r.birth_month",args));
        result.put("ages",db.rows("SELECT CASE WHEN birth_date IS NULL THEN 'Unknown' WHEN extract(year FROM age(date '"+f.today()+"',birth_date))<5 THEN '0–4' WHEN extract(year FROM age(date '"+f.today()+"',birth_date))<10 THEN '5–9' WHEN extract(year FROM age(date '"+f.today()+"',birth_date))<15 THEN '10–14' WHEN extract(year FROM age(date '"+f.today()+"',birth_date))<18 THEN '15–17' ELSE '18+' END name,count(*) count"+from+" GROUP BY 1 ORDER BY 1",args));
        result.put("coverage",db.rows("SELECT location_status name,count(*) count"+from+" GROUP BY location_status ORDER BY count DESC",args));
        result.put("sources",db.rows("SELECT s.source_type name,count(DISTINCT r.id) count FROM directory_people r JOIN directory_sources s ON s.person_id=r.id"+f.sql()+" GROUP BY s.source_type ORDER BY count DESC",args));
        result.put("activity",db.rows("SELECT to_char(a.occurred_at AT TIME ZONE 'Asia/Colombo','YYYY-MM') name,a.activity_type type,count(DISTINCT a.event_id) count FROM directory_people r JOIN directory_activities a ON a.person_id=r.id"+f.sql()+activityDateSql(filters)+" GROUP BY 1,2 ORDER BY 1 DESC LIMIT 36",activityArgs(f,filters)));
        result.put("unit","Directory records; identities are only combined after approval");result.put("asOf",f.today().toString());return result;
    }
    private String activityDateSql(Map<String,Object> f){String sql="";if(!text(f,"activityFrom").isEmpty())sql+=" AND a.occurred_at>=?::timestamptz";if(!text(f,"activityTo").isEmpty())sql+=" AND a.occurred_at<?::timestamptz";if(Set.of("KIDS_CHAMP","BIRTHDAY").contains(text(f,"activity")))sql+=" AND a.activity_type=?";return sql;}
    private Object[] activityArgs(DirectoryFilters f,Map<String,Object> filters){var a=new ArrayList<>(f.args());if(!text(filters,"activityFrom").isEmpty())a.add(LocalDate.parse(text(filters,"activityFrom")).atStartOfDay(ZONE).toInstant().toString());if(!text(filters,"activityTo").isEmpty())a.add(LocalDate.parse(text(filters,"activityTo")).plusDays(1).atStartOfDay(ZONE).toInstant().toString());if(Set.of("KIDS_CHAMP","BIRTHDAY").contains(text(filters,"activity")))a.add(text(filters,"activity"));return a.toArray();}
    public Map<String,Object> shared(Map<String,Object> request){
        var f=DirectoryFilters.from(object(request.get("filters")));String field=text(request,"field");int page=integer(request,"page",0,0,100000);
        String expression=DirectoryFilters.SHARED.get(field),join="";
        if(field.equals("phone")||field.equals("email")){expression="m.value";join=" JOIN directory_methods m ON m.person_id=r.id AND m.kind='"+field.toUpperCase(Locale.ROOT)+"'";}
        if(expression==null)throw invalid("Choose a supported duplicate field.");
        String group="SELECT "+expression+" value,count(DISTINCT r.id) count FROM directory_people r"+join+f.sql()+" AND nullif("+expression+",'') IS NOT NULL GROUP BY 1 HAVING count(DISTINCT r.id)>1";
        var args=new ArrayList<>(f.args());args.add(page*50);
        return Map.of("groups",db.rows(group+" ORDER BY count DESC,value LIMIT 50 OFFSET ?",args.toArray()),"total",db.count("SELECT count(*) FROM ("+group+") g",f.args().toArray()),"field",field,"page",page);
    }
    public List<Map<String,Object>> candidates(Map<String,Object> request){
        var f=DirectoryFilters.from(object(request.get("filters")));int page=integer(request,"page",0,0,10000);
        var args=new ArrayList<>(f.args()); args.add(page*50);
        return db.rows("""
            WITH filtered AS (SELECT r.* FROM directory_people r
            """+f.sql()+"""
            ) SELECT DISTINCT ON (r.id, b.id) r.id first_id,b.id second_id,r.full_name first_name,b.full_name second_name,r.birth_date first_birth_date,b.birth_date second_birth_date,
                r.birth_month,r.birth_day,m.value phone,r.version first_version,b.version second_version,
                CASE WHEN lower(trim(b.full_name))<>lower(trim(r.full_name)) THEN 'Similar name, same phone and birthday; verify identity' WHEN r.birth_date IS NOT NULL AND r.birth_date=b.birth_date THEN 'Same phone, name and full birthday' ELSE 'Same phone, name and birthday; check unknown years' END evidence
            FROM filtered r JOIN directory_methods m ON m.person_id=r.id AND m.kind='PHONE'
            JOIN directory_methods n ON n.kind='PHONE' AND n.value=m.value AND n.person_id>r.id
            JOIN filtered b ON b.id=n.person_id AND (lower(trim(b.full_name))=lower(trim(r.full_name)) OR similarity(lower(b.full_name),lower(r.full_name))>=0.75) AND b.birth_month=r.birth_month AND b.birth_day=r.birth_day
            WHERE r.full_name<>'' AND (r.birth_date IS NULL OR b.birth_date IS NULL OR r.birth_date=b.birth_date)
              AND NOT EXISTS(SELECT 1 FROM directory_duplicate_dismissals x WHERE x.first_id=r.id AND x.second_id=b.id AND x.first_version=r.version AND x.second_version=b.version)
            ORDER BY r.id,b.id,m.value LIMIT 50 OFFSET ?
            """,args.toArray());
    }
}
