package lk.apluskids.platform.directory;

import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static lk.apluskids.platform.directory.DirectorySupport.*;

@Service
public class DirectoryEdits {
    final DirectorySupport db;
    public DirectoryEdits(DirectorySupport db){this.db=db;}
    public Map<String,Object> snapshot(UUID id){
        var result=new LinkedHashMap<String,Object>();
        result.put("profile",db.one("SELECT * FROM directory_people WHERE id=?",id));
        result.put("methods",db.rows("SELECT kind,value,original,verified FROM directory_methods WHERE person_id=? ORDER BY kind,value",id));
        result.put("sources",db.rows("SELECT * FROM directory_sources WHERE person_id=? ORDER BY source_type,source_id",id));
        return result;
    }
    public Map<String,Object> lock(UUID id,long version){
        var current=db.one("SELECT * FROM directory_people WHERE id=? FOR UPDATE",id);
        if(((Number)current.get("version")).longValue()!=version)throw conflict("This record changed. Refresh it and review the new values.");
        if(Set.of("ERASED","MERGED").contains(current.get("state")))throw conflict("Open the surviving active record before editing.");
        return current;
    }
    public Map<String,Object> normalize(Map<String,Object> body){
        return normalize(body,12);
    }
    public Map<String,Object> normalize(Map<String,Object> body,long methodLimit){
        var values=new LinkedHashMap<String,Object>();
        values.put("full_name",required(body,"full_name",120));
        String dob=text(body,"birth_date"); LocalDate date=null;int month=integer(body,"birth_month",0,0,12),day=integer(body,"birth_day",0,0,31);
        if(!dob.isEmpty()){
            try{date=LocalDate.parse(dob);}catch(Exception e){throw invalid("Enter a valid full birth date, or leave the year unknown.");}
            if(date.isAfter(LocalDate.now(ZONE))||date.getYear()<1900)throw invalid("The birth date must be between 1900 and today.");month=date.getMonthValue();day=date.getDayOfMonth();
        }else if(month>0||day>0){try{MonthDay.of(month,day);}catch(Exception e){throw invalid("Enter a valid birthday day and month.");}}
        values.put("birth_date",date==null?null:date.toString());values.put("birth_month",month==0?null:month);values.put("birth_day",day==0?null:day);
        for(var field:Map.of("address",1000,"hometown",120,"recorded_age",100).entrySet()) {String value=text(body,field.getKey());if(value.length()>field.getValue())throw invalid(field.getKey()+" is too long.");values.put(field.getKey(),value.isBlank()?null:value);}
        String country=text(body,"country_code").toUpperCase(Locale.ROOT),province=text(body,"province_code"),district=text(body,"district_code"),place=text(body,"place_id");
        if(!country.isEmpty()&&!Set.of(Locale.getISOCountries()).contains(country))throw invalid("Choose a valid two-letter country code.");
        if(!place.isEmpty()){
            var p=db.one("SELECT p.name,p.district_code,d.province_code FROM directory_places p JOIN directory_areas d ON d.code=p.district_code WHERE p.id=?",uuid(place));
            country="LK";district=p.get("district_code").toString();province=p.get("province_code").toString();values.put("hometown",p.get("name"));
        }
        if(!district.isEmpty()){
            var d=db.one("SELECT province_code FROM directory_areas WHERE code=? AND kind='DISTRICT'",district);
            if(!province.isEmpty()&&!province.equals(d.get("province_code")))throw invalid("The district does not belong to that province.");province=d.get("province_code").toString();country="LK";
        }
        if(!province.isEmpty()){
            if(db.count("SELECT count(*) FROM directory_areas WHERE code=? AND kind='PROVINCE'",province)!=1)throw invalid("Choose a valid province.");
            if(!country.isEmpty()&&!country.equals("LK"))throw invalid("Sri Lankan provinces cannot be assigned to another country.");country="LK";
        }
        values.put("country_code",blank(country));values.put("province_code",blank(province));values.put("district_code",blank(district));values.put("place_id",blank(place));
        values.put("location_status",country.isEmpty()?"UNKNOWN":!country.equals("LK")||!province.isEmpty()?"CONFIRMED":"UNKNOWN");
        List<Map<String,Object>> methods=new ArrayList<>();
        Object raw=body.get("methods");if(raw!=null && !(raw instanceof List<?>))throw invalid("Contact methods must be a list.");
        if(raw instanceof List<?> items){
            if(items.size()>methodLimit)throw invalid("Too many new contact methods in this change.");
            Set<String> distinct=new HashSet<>();
            for(Object item:items){Map<String,Object> m=object(item);String kind=text(m,"kind"),value=required(m,"value",254),normalized;
                if(kind.equals("PHONE")){normalized=db.jdbc.queryForObject("SELECT directory_normal_phone(?)",String.class,value);if(normalized==null)throw invalid("Enter one valid phone number per contact field, including the country code for international numbers.");}
                else if(kind.equals("EMAIL")){normalized=value.toLowerCase(Locale.ROOT);if(!normalized.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))throw invalid("Enter a valid email address.");}
                else throw invalid("Contact methods must be phone numbers or email addresses.");
                if(distinct.add(kind+":"+normalized))methods.add(Map.of("kind",kind,"value",normalized,"original",value,"verified",false));
            }
        }
        values.put("methods",methods);return values;
    }
    public boolean needsApproval(UUID id){return db.count("SELECT count(*) FROM directory_sources WHERE person_id=? AND source_type IN ('REGISTERED','GUEST')",id)>0;}
    @Transactional
    public Map<String,Object> edit(Actor actor,UUID id,Map<String,Object> body){
        long version=integer(body,"version",-1,0,Integer.MAX_VALUE); lock(id,version);
        if(needsApproval(id))throw conflict("Changes to linked child profiles need approval. Use Submit for approval.");
        apply(actor.id(),id,normalize(body,12+db.count("SELECT count(*) FROM directory_methods WHERE person_id=?",id)),required(body,"reason",1000),false);return snapshot(id);
    }
    /** Caller holds the target lock and has verified the frozen approval version. */
    public void apply(UUID actor,UUID id,Map<String,Object> values,String reason,boolean syncProfiles){
        var before=snapshot(id);
        db.jdbc.update("""
            UPDATE directory_people SET full_name=?,birth_date=?::date,birth_month=?,birth_day=?,recorded_age=?,address=?,country_code=?,province_code=?,district_code=?,place_id=?::uuid,hometown=?,location_status=?,edited=true,version=version+1,updated_at=now() WHERE id=?
            """,values.get("full_name"),values.get("birth_date"),values.get("birth_month"),values.get("birth_day"),values.get("recorded_age"),values.get("address"),values.get("country_code"),values.get("province_code"),values.get("district_code"),values.get("place_id"),values.get("hometown"),values.get("location_status"),id);
        // Unchanged verification survives; an added/changed method is never marked verified by an administrator edit.
        var old=db.rows("SELECT kind,value,verified FROM directory_methods WHERE person_id=?",id);
        db.jdbc.update("DELETE FROM directory_methods WHERE person_id=?",id);
        for(Object raw:(List<?>)values.getOrDefault("methods",List.of())){
            var m=object(raw);boolean verified=old.stream().anyMatch(o->o.get("kind").equals(m.get("kind"))&&o.get("value").equals(m.get("value"))&&Boolean.TRUE.equals(o.get("verified")));
            db.jdbc.update("INSERT INTO directory_methods VALUES(?,?,?,?,?)",id,m.get("kind"),m.get("value"),m.get("original"),verified);
        }
        if(syncProfiles){
            for(var source:db.rows("SELECT source_type,source_id FROM directory_sources WHERE person_id=? AND source_type IN ('REGISTERED','GUEST')",id)){
                if(values.get("birth_date")==null)throw invalid("A linked registered or programme profile requires its verified full birth date. Resolve the conflict before applying.");
                String province=values.get("province_code")==null?null:db.jdbc.queryForObject("SELECT name FROM directory_areas WHERE code=?",String.class,values.get("province_code"));
                UUID ref=uuid(source.get("source_id"));
                if(source.get("source_type").equals("REGISTERED")) db.jdbc.update("UPDATE child_profiles SET full_name=?,date_of_birth=?::date,address=?,country_code=coalesce(?,country_code),province=coalesce(?,province),hometown=coalesce(?,hometown),version=version+1,updated_at=now() WHERE public_id=?",values.get("full_name"),values.get("birth_date"),values.get("address"),values.get("country_code"),province,values.get("hometown"),ref);
                else db.jdbc.update("UPDATE kids_champ_guest_participants SET child_name=?,normalized_child_name=lower(regexp_replace(trim(?),'\\s+',' ','g')),date_of_birth=?::date,province=coalesce(?,province),hometown=coalesce(?,hometown),version=version+1,updated_at=now() WHERE public_id=?",values.get("full_name"),values.get("full_name"),values.get("birth_date"),province,values.get("hometown"),ref);
            }
        }
        audit(id,actor,"EDIT",reason,before,snapshot(id));
    }
    public void audit(UUID id,UUID actor,String action,String reason,Object before,Object after){db.jdbc.update("INSERT INTO directory_revisions(person_id,actor_id,action,reason,before_data,after_data) VALUES(?,?,?,?,?::jsonb,?::jsonb)",id,actor,action,reason,json(before),json(after));}
    private Object blank(String value){return value.isEmpty()?null:value;}
}
