/* Standalone operator workflow: backup -> disposable restore -> migrate/test -> apply.
 * Never starts application jobs or sends email. Credentials stay in private config/environment.
 */
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.*;
import java.sql.*;
import java.util.*;
import java.net.URI;
import org.flywaydb.core.Flyway;
import org.yaml.snakeyaml.*;
import org.yaml.snakeyaml.constructor.SafeConstructor;

public class DirectoryDatabase {
    static final ObjectMapper JSON=new ObjectMapper();
    record DB(String url,String user,String password){
        Connection connect()throws Exception{return DriverManager.getConnection(url,user,password);}
        String name(){return URI.create(url.substring(5)).getPath().substring(1);}
        DB named(String name){return new DB(url.substring(0,url.lastIndexOf('/')+1)+name,user,password);}
    }
    public static DB config()throws Exception{
        Map<?,?> root=new Yaml(new SafeConstructor(new LoaderOptions())).load(Files.newInputStream(Path.of("application-local.yml")));
        Map<?,?> ds=(Map<?,?>)((Map<?,?>)root.get("spring")).get("datasource");
        return new DB(resolve(ds.get("url"),"DB_URL","jdbc:postgresql://localhost:5432/aplus_kids"),resolve(ds.get("username"),"DB_USERNAME","postgres"),resolve(ds.get("password"),"DB_PASSWORD",null));
    }
    static String resolve(Object value,String env,String fallback){String v=value==null?System.getenv().getOrDefault(env,fallback):value.toString();if(v!=null&&v.startsWith("${")&&v.endsWith("}")){String[] p=v.substring(2,v.length()-1).split(":",2);return System.getenv().getOrDefault(p[0],p.length>1?p[1]:null);}return v;}
    static void pg(String command,DB db,Path log,String...args)throws Exception{
        var list=new ArrayList<String>();list.add("C:/Program Files/PostgreSQL/18/bin/"+command+".exe");list.addAll(List.of(args));var p=new ProcessBuilder(list);URI uri=URI.create(db.url.substring(5));
        p.environment().putAll(Map.of("PGHOST",uri.getHost(),"PGPORT",Integer.toString(uri.getPort()<0?5432:uri.getPort()),"PGUSER",db.user,"PGPASSWORD",db.password,"PGDATABASE",db.name(),"PGCLIENTENCODING","UTF8"));
        p.redirectErrorStream(true).redirectOutput(log.toFile());if(p.start().waitFor()!=0)throw new IllegalStateException(command+" failed; see private operator log.");
    }
    static void migrate(DB db){Flyway.configure().dataSource(db.url,db.user,db.password).locations("filesystem:"+Path.of("src/main/resources/db/migration").toAbsolutePath()).cleanDisabled(true).validateOnMigrate(true).load().migrate();}
    static Map<String,Long> counts(DB db)throws Exception{var out=new LinkedHashMap<String,Long>();try(var c=db.connect();var s=c.createStatement()){for(String table:List.of("users","child_profiles","kids_champ_guest_contacts","kids_champ_guest_participants","kids_champ_submissions","imported_child_records","legacy_contact_import_rows")){try(var r=s.executeQuery("SELECT count(*) FROM "+table)){r.next();out.put(table,r.getLong(1));}}}return out;}
    static void verify(DB db)throws Exception{try(var c=db.connect();var s=c.createStatement()){
        for(String q:List.of("SELECT count(*)=9 FROM directory_areas WHERE kind='PROVINCE'","SELECT count(*)=25 FROM directory_areas WHERE kind='DISTRICT'","SELECT count(*)=0 FROM directory_source_feed f LEFT JOIN directory_sources s USING(source_type,source_id) WHERE s.source_id IS NULL","SELECT count(*)=0 FROM directory_people WHERE birth_date IS NULL AND birth_month IS NOT NULL AND birth_day IS NULL","SELECT count(*)=(SELECT count(*) FROM directory_sources) FROM directory_people")){try(var r=s.executeQuery(q)){r.next();if(!r.getBoolean(1))throw new IllegalStateException("Directory migration invariant failed: "+q);}}
        try(var r=s.executeQuery("SELECT count(*) records,count(*) FILTER(WHERE birth_date IS NULL) unknown_year,count(*) FILTER(WHERE province_code IS NOT NULL) mapped_province FROM directory_people")){r.next();System.out.println(JSON.writeValueAsString(Map.of("records",r.getLong(1),"unknownBirthYears",r.getLong(2),"mappedProvince",r.getLong(3))));}
    }}
    public static void main(String[] args)throws Exception{
        if(args.length!=2)throw new IllegalArgumentException("Use prepare|migrate-test|verify|apply|cleanup <private-backup-directory>");
        DB live=config();Path dir=Path.of(args[1]).toAbsolutePath(),stateFile=dir.resolve("directory-rehearsal.json");if(!Files.isDirectory(dir))throw new IllegalArgumentException("Create a private backup directory first.");
        if(args[0].equals("prepare")){
            if(Files.exists(stateFile)||Files.exists(dir.resolve("before-directory.dump")))throw new IllegalArgumentException("Choose a new backup directory.");
            String name="aplus_directory_test_"+UUID.randomUUID().toString().replace("-","").substring(0,16);
            Map<String,Object> state=new LinkedHashMap<>();state.put("testDatabase",name);state.put("before",counts(live));state.put("createdAt",java.time.Instant.now().toString());
            pg("pg_dump",live,dir.resolve("dump.log"),"--format=custom","--no-password","--file",dir.resolve("before-directory.dump").toString());
            try(var c=live.connect();var s=c.createStatement()){s.execute("CREATE DATABASE "+name+" TEMPLATE template0");}
            Files.writeString(stateFile,JSON.writerWithDefaultPrettyPrinter().writeValueAsString(state));
            pg("pg_restore",live.named(name),dir.resolve("restore.log"),"--no-password","--no-owner","--no-privileges","--exit-on-error","--dbname",name,dir.resolve("before-directory.dump").toString());
            System.out.println("Backup restored for rehearsal: "+name);return;
        }
        var state=JSON.readTree(stateFile.toFile());String name=state.path("testDatabase").asText();if(!name.matches("aplus_directory_test_[a-f0-9]{16}")||name.equals(live.name()))throw new IllegalArgumentException("Invalid disposable database reference.");DB test=live.named(name);
        switch(args[0]){
            case "migrate-test" -> {migrate(test);verify(test);}
            case "verify" -> verify(live);
            case "apply" -> {verify(test);var before=counts(live);String stamp=java.time.Instant.now().toString().replaceAll("[^0-9]","");pg("pg_dump",live,dir.resolve("release-backup-"+stamp+".log"),"--format=custom","--no-password","--file",dir.resolve("before-release-"+stamp+".dump").toString());migrate(live);if(!before.equals(counts(live)))throw new IllegalStateException("Source counts changed during migration.");verify(live);Files.writeString(dir.resolve("directory-applied.json"),JSON.writerWithDefaultPrettyPrinter().writeValueAsString(Map.of("before",before,"after",counts(live),"appliedAt",java.time.Instant.now().toString())));}
            case "cleanup" -> {try(var c=live.connect();var s=c.createStatement()){s.execute("DROP DATABASE "+name+" WITH (FORCE)");}System.out.println("Removed only this workflow's disposable rehearsal database.");}
            default -> throw new IllegalArgumentException("Unknown operation.");
        }
    }
}
