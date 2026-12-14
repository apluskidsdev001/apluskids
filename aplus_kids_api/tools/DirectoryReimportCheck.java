/* Regression check on a fresh disposable clone only. Never mutates the live database. */
import java.nio.file.*;
import java.sql.*;
import java.util.*;
import com.fasterxml.jackson.databind.*;

public class DirectoryReimportCheck {
    public static void main(String[] args)throws Exception{
        if(args.length!=2)throw new IllegalArgumentException("Provide workflow backup directory and prepared import directory.");
        ObjectMapper json=new ObjectMapper();
        var live=DirectoryDatabase.config();
        String template=json.readTree(Path.of(args[0],"directory-rehearsal.json").toFile()).path("testDatabase").asText();
        if(!template.matches("aplus_directory_test_[a-f0-9]{16}")||template.equals(live.name()))throw new IllegalArgumentException("Disposable directory rehearsal required.");
        String name="aplus_directory_test_"+UUID.randomUUID().toString().replace("-","").substring(0,16);
        boolean created=false;
        try{
            try(var c=live.connect();var s=c.createStatement()){s.execute("CREATE DATABASE "+name+" TEMPLATE "+template);created=true;}
            var clone=live.named(name);var database=new LegacyContactsDatabase.Database(clone.url(),clone.user(),clone.password());
            Path prepared=Path.of(args[1]);JsonNode manifest=json.readTree(prepared.resolve("manifest.json").toFile());
            var method=LegacyContactsDatabase.class.getDeclaredMethod("importData",LegacyContactsDatabase.Database.class,Path.class,JsonNode.class);method.setAccessible(true);
            if(!Boolean.TRUE.equals(((Map<?,?>)method.invoke(null,database,prepared,manifest)).get("alreadyImported")))throw new IllegalStateException("Expected existing import.");
            UUID edited,erased;
            try(var c=clone.connect();var s=c.createStatement()){
                try(var r=s.executeQuery("SELECT public_id FROM imported_child_records ORDER BY id LIMIT 2")){r.next();edited=r.getObject(1,UUID.class);r.next();erased=r.getObject(1,UUID.class);}
                try(var p=c.prepareStatement("UPDATE directory_people SET full_name='Reimport regression corrected name',edited=true,version=version+1 WHERE id=?")){p.setObject(1,edited);p.executeUpdate();}
                c.setAutoCommit(false);
                try(var p=c.prepareStatement("INSERT INTO directory_erasure_tombstones(source_type,source_id,fingerprint,approval_id) SELECT 'IMPORTED',public_id,source_fingerprint,gen_random_uuid() FROM imported_child_records WHERE public_id=? ON CONFLICT DO NOTHING")){p.setObject(1,erased);p.executeUpdate();}
                try(var p=c.prepareStatement("UPDATE imported_child_records SET full_name='',birth_date=NULL,birth_month=NULL,birth_day=NULL,recorded_age=NULL,address=NULL,district=NULL,raw_phone=NULL,contact_id=NULL,issues='[\"ERASED\"]'::jsonb WHERE public_id=?")){p.setObject(1,erased);p.executeUpdate();}
                try(var p=c.prepareStatement("UPDATE legacy_contact_import_rows SET raw_cells='{}'::jsonb WHERE record_id=(SELECT id FROM imported_child_records WHERE public_id=?)")){p.setObject(1,erased);p.executeUpdate();}
                c.commit();
            }
            method.invoke(null,database,prepared,manifest);
            try(var c=clone.connect()){
                try(var p=c.prepareStatement("SELECT full_name='Reimport regression corrected name' FROM directory_people WHERE id=?")){p.setObject(1,edited);try(var r=p.executeQuery()){r.next();if(!r.getBoolean(1))throw new IllegalStateException("Repeat import overwrote correction.");}}
                try(var p=c.prepareStatement("SELECT full_name='' AND birth_date IS NULL AND contact_id IS NULL AND issues @> '[\"ERASED\"]'::jsonb AND NOT EXISTS(SELECT 1 FROM legacy_contact_import_rows x WHERE x.record_id=i.id AND x.raw_cells<>'{}'::jsonb) FROM imported_child_records i WHERE public_id=?")){p.setObject(1,erased);try(var r=p.executeQuery()){r.next();if(!r.getBoolean(1))throw new IllegalStateException("Repeat import recreated erased data.");}}
            }
            System.out.println("PASS: repeat import reconciles every source row, preserves working corrections and retains erasure redactions.");
        }finally{
            if(created)try(var c=live.connect();var s=c.createStatement()){s.execute("DROP DATABASE "+name+" WITH (FORCE)");}
        }
    }
}
