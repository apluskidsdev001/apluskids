package lk.apluskids.platform.directory;

import java.time.*;
import java.util.*;
import static lk.apluskids.platform.directory.DirectorySupport.*;

/** One bounded, parameterized definition for records, selections, duplicates and aggregates. */
public record DirectoryFilters(String sql,List<Object> args, String order, LocalDate today) {
    public static final Map<String,String> SHARED = Map.ofEntries(
        Map.entry("name","lower(trim(r.full_name))"),Map.entry("birthDate","r.birth_date::text"),
        Map.entry("birthday","lpad(r.birth_month::text,2,'0')||'-'||lpad(r.birth_day::text,2,'0')"),
        Map.entry("birthYear","extract(year FROM r.birth_date)::int::text"),Map.entry("recordedAge","r.recorded_age"),
        Map.entry("address","lower(trim(r.address))"),Map.entry("hometown","lower(trim(r.hometown))"),
        Map.entry("district","r.district_code"),Map.entry("province","r.province_code"),Map.entry("country","r.country_code")
    );
    public static DirectoryFilters from(Map<String,?> input) { return from(input,LocalDate.now(ZONE)); }
    static DirectoryFilters from(Map<String,?> input,LocalDate today) {
        Map<String,?> f=input==null?Map.of():input;
        StringBuilder sql=new StringBuilder(" WHERE r.state <> 'ERASED'"); List<Object> args=new ArrayList<>();
        String state=text(f,"state"); if(state.isEmpty()) state="ACTIVE";
        if(!Set.of("ALL","ACTIVE","ARCHIVED","MERGED").contains(state)) throw invalid("Choose a valid record status.");
        if(!state.equals("ALL")){sql.append(" AND r.state=?");args.add(state);}
        String source=text(f,"source");
        if(!source.isEmpty()&&!source.equals("ALL")) {
            if(!Set.of("IMPORTED","REGISTERED","GUEST","BIRTHDAY").contains(source))throw invalid("Choose a valid source.");
            sql.append(" AND EXISTS(SELECT 1 FROM directory_sources s WHERE s.person_id=r.id AND s.source_type=?)");args.add(source);
        }
        String search=text(f,"search"); if(search.length()>150)throw invalid("Search is limited to 150 characters.");
        if(!search.isEmpty()) {
            String value="%"+search.toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_")+"%";
            sql.append(" AND (lower(r.full_name) LIKE ? ESCAPE '!' OR lower(r.address) LIKE ? ESCAPE '!' OR lower(r.hometown) LIKE ? ESCAPE '!' OR EXISTS(SELECT 1 FROM directory_methods m WHERE m.person_id=r.id AND lower(m.value) LIKE ? ESCAPE '!'))");
            Collections.addAll(args,value,value,value,value);
        }
        for(var item:Map.of("country","country_code","province","province_code","district","district_code","place","place_id","locationStatus","location_status").entrySet()) {
            String value=text(f,item.getKey());if(value.length()>80)throw invalid("Invalid location filter.");
            if(value.equals("UNKNOWN"))sql.append(" AND r.").append(item.getValue()).append(" IS NULL");
            else if(!value.isEmpty()) {
                Object param=item.getKey().equals("place")?uuid(value):value;
                sql.append(" AND r.").append(item.getValue()).append(item.getKey().equals("place")?"=?::uuid":"=?");
                args.add(param);
            }
        }
        if(text(f,"locationStatus").equals("UNKNOWN")) { // status uses an explicit value, unlike nullable geographical keys
            int index=sql.indexOf("r.location_status IS NULL"); if(index>=0)sql.replace(index,index+"r.location_status IS NULL".length(),"r.location_status='UNKNOWN'");
        }
        String town=text(f,"hometown");if(!town.isEmpty()){sql.append(" AND lower(r.hometown)=lower(?)");args.add(town);}
        String sheet=text(f,"sheet");if(!sheet.isEmpty()) {if(sheet.length()>150)throw invalid("Invalid sheet."); sql.append(" AND EXISTS(SELECT 1 FROM directory_sources s JOIN imported_child_records i ON i.public_id=s.source_id JOIN legacy_contact_import_rows x ON x.record_id=i.id WHERE s.source_type='IMPORTED' AND s.person_id=r.id AND x.sheet_name=?)");args.add(sheet);}
        int month=integer(f,"month",0,0,12),day=integer(f,"day",0,0,31);
        if(month>0){sql.append(" AND r.birth_month=?");args.add(month);} if(day>0){sql.append(" AND r.birth_day=?");args.add(day);}
        if(text(f,"missingBirthday").equals("true"))sql.append(" AND (r.birth_month IS NULL OR r.birth_day IS NULL)");
        if(text(f,"unknownAge").equals("true")||text(f,"birthYear").equals("UNKNOWN"))sql.append(" AND r.birth_date IS NULL");
        if(!text(f,"birthYear").isEmpty()&&!text(f,"birthYear").equals("UNKNOWN")) {
            int y=integer(f,"birthYear",0,1900,today.getYear()); sql.append(" AND r.birth_date>=?::date AND r.birth_date<?::date");args.add(LocalDate.of(y,1,1).toString());args.add(LocalDate.of(y+1,1,1).toString());
        }
        String age="extract(year FROM age(?::date,r.birth_date))";
        for(String field:List.of("birthYearFrom","birthYearTo"))if(!text(f,field).isEmpty()){
            int year=integer(f,field,0,1900,today.getYear());sql.append(" AND extract(year FROM r.birth_date)").append(field.endsWith("From")?">=?":"<=?");args.add(year);
        }
        if(!text(f,"birthYearFrom").isEmpty()&&!text(f,"birthYearTo").isEmpty()&&integer(f,"birthYearFrom",0,1900,today.getYear())>integer(f,"birthYearTo",0,1900,today.getYear()))throw invalid("Birth year range is reversed.");
        if(!text(f,"importYear").isEmpty()){
            int year=integer(f,"importYear",0,2000,today.getYear());sql.append(" AND EXISTS(SELECT 1 FROM directory_sources s JOIN imported_child_records i ON i.public_id=s.source_id JOIN legacy_contact_import_rows x ON x.record_id=i.id JOIN legacy_contact_imports b ON b.id=x.import_id WHERE s.source_type='IMPORTED' AND s.person_id=r.id AND extract(year FROM b.imported_at AT TIME ZONE 'Asia/Colombo')=?)");args.add(year);
        }
        for(String field:List.of("minAge","maxAge"))if(!text(f,field).isEmpty()) {int n=integer(f,field,0,0,150);sql.append(" AND ").append(age).append(field.equals("minAge")?">=?":"<=?");args.add(today.toString());args.add(n);}
        if(!text(f,"minAge").isEmpty()&&!text(f,"maxAge").isEmpty()&&integer(f,"minAge",0,0,150)>integer(f,"maxAge",0,0,150))throw invalid("Minimum age must not exceed maximum age.");
        for(String field:List.of("recordedMin","recordedMax")) if(!text(f,field).isEmpty()){int n=integer(f,field,0,0,150);sql.append(" AND CASE WHEN r.recorded_age ~ '^[0-9]{1,3}(\\.[0-9]{1,2})?$' THEN r.recorded_age::numeric END ").append(field.equals("recordedMin")?">=?":"<=?");args.add(n);}
        String birthday=text(f,"birthday");
        if(!birthday.isEmpty()) {
            LocalDate start=today,end=today;
            switch(birthday) {
                case "TODAY" -> {} case "PAST7" -> start=today.minusDays(7); case "PAST30" -> start=today.minusDays(30);
                case "NEXT7" -> end=today.plusDays(7); case "NEXT30" -> end=today.plusDays(30);case "NEXT90" -> end=today.plusDays(90);
                case "CUSTOM" -> {start=date(f,"birthdayFrom");end=date(f,"birthdayTo");}
                default -> throw invalid("Choose a valid birthday window.");
            }
            if(end.isBefore(start)||end.isAfter(start.plusDays(366)))throw invalid("Birthday windows must be between 0 and 366 days.");
            sql.append(" AND EXISTS(SELECT 1 FROM generate_series(?,?) y WHERE directory_birthday_in_year(r.birth_month,r.birth_day,y) BETWEEN ?::date AND ?::date)");
            Collections.addAll(args,start.getYear(),end.getYear(),start.toString(),end.toString());
        }
        String activity=text(f,"activity");
        if(!text(f,"activityFrom").isEmpty()&&!text(f,"activityTo").isEmpty()&&date(f,"activityTo").isBefore(date(f,"activityFrom")))throw invalid("Activity date range is reversed.");
        for(String field:List.of("activityMin","activityMax"))if(!text(f,field).isEmpty()){
            int n=integer(f,field,0,0,1000000);sql.append(" AND (SELECT count(*) FROM directory_activities a WHERE a.person_id=r.id)").append(field.equals("activityMin")?">=?":"<=?");args.add(n);
        }
        if(!activity.isEmpty()||!text(f,"activityFrom").isEmpty()||!text(f,"activityTo").isEmpty()) {
            if(!Set.of("","ANY","NONE","KIDS_CHAMP","BIRTHDAY").contains(activity))throw invalid("Choose a valid activity.");
            sql.append(activity.equals("NONE")?" AND NOT EXISTS(":" AND EXISTS(").append("SELECT 1 FROM directory_activities a WHERE a.person_id=r.id");
            if(!activity.isEmpty()&&!Set.of("ANY","NONE").contains(activity)){sql.append(" AND a.activity_type=?");args.add(activity);}
            if(!text(f,"activityFrom").isEmpty()){sql.append(" AND a.occurred_at>=?::timestamptz");args.add(date(f,"activityFrom").atStartOfDay(ZONE).toInstant().toString());}
            if(!text(f,"activityTo").isEmpty()){sql.append(" AND a.occurred_at<?::timestamptz");args.add(date(f,"activityTo").plusDays(1).atStartOfDay(ZONE).toInstant().toString());}sql.append(")");
        }
        if(text(f,"needsReview").equals("true"))sql.append(" AND (r.birth_date IS NULL OR r.full_name='' OR r.location_status IN ('UNKNOWN','INVALID','AMBIGUOUS') OR NOT EXISTS(SELECT 1 FROM directory_methods m WHERE m.person_id=r.id AND m.kind='PHONE'))");
        if(text(f,"repair").equals("DISTRICT_ALIAS"))sql.append(" AND lower(trim(r.original_district))='monaragala'");
        if(text(f,"repair").equals("SWAPPED_DISTRICT"))sql.append(" AND EXISTS(SELECT 1 FROM directory_sources s JOIN imported_child_records i ON s.source_type='IMPORTED' AND i.public_id=s.source_id JOIN directory_areas a ON a.kind='DISTRICT' AND lower(a.name)=lower(trim(i.raw_phone)) WHERE s.person_id=r.id AND directory_normal_phone(i.district) IS NOT NULL)");
        String shared=text(f,"sharedField"), value=text(f,"sharedValue");
        if(!shared.isEmpty()){
            if(shared.equals("phone")||shared.equals("email")){sql.append(" AND EXISTS(SELECT 1 FROM directory_methods m WHERE m.person_id=r.id AND m.kind=? AND m.value=?)");args.add(shared.toUpperCase(Locale.ROOT));args.add(value);}
            else{String expression=SHARED.get(shared);if(expression==null)throw invalid("Invalid shared-value field.");sql.append(" AND ").append(expression).append("=?");args.add(value);}
        }
        String order=switch(text(f,"sort")){
            case "name" -> "lower(r.full_name),r.id";
            case "updated" -> "r.updated_at DESC,r.id";
            case "activity" -> "(SELECT max(a.occurred_at) FROM directory_activities a WHERE a.person_id=r.id) DESC NULLS LAST,r.id";
            case "birthday" -> "CASE WHEN directory_birthday_in_year(r.birth_month,r.birth_day,"+today.getYear()+")>='"+today+"'::date THEN directory_birthday_in_year(r.birth_month,r.birth_day,"+today.getYear()+") ELSE directory_birthday_in_year(r.birth_month,r.birth_day,"+(today.getYear()+1)+") END NULLS LAST,r.id";
            default -> "r.created_at,r.id";
        };
        return new DirectoryFilters(sql.toString(),args,order,today);
    }
    private static LocalDate date(Map<String,?> f,String name){try{return LocalDate.parse(text(f,name));}catch(Exception e){throw invalid("Choose a valid "+name+" date.");}}
}
