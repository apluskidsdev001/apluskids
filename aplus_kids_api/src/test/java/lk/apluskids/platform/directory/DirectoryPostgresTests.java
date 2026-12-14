package lk.apluskids.platform.directory;

import java.nio.file.*;
import java.time.*;
import java.util.*;
import javax.sql.DataSource;
import lk.apluskids.platform.adminmanagement.AccountPermanentDeletionService;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.*;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.annotation.*;
import org.yaml.snakeyaml.*;
import org.yaml.snakeyaml.constructor.SafeConstructor;
import static lk.apluskids.platform.directory.DirectorySupport.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Runs only on an explicitly named disposable restored PostgreSQL database. Every test rolls back. */
@SpringJUnitConfig(DirectoryPostgresTests.Config.class)
@EnabledIfEnvironmentVariable(named="APLUS_DIRECTORY_TEST_DB",matches="aplus_directory_test_[a-f0-9]{16}")
@Transactional
class DirectoryPostgresTests {
    @Configuration @EnableTransactionManagement static class Config {
        @Bean DataSource ds()throws Exception{
            var root=(Map<?,?>)new Yaml(new SafeConstructor(new LoaderOptions())).load(Files.newInputStream(Path.of("application-local.yml")));var ds=(Map<?,?>)((Map<?,?>)root.get("spring")).get("datasource");
            String name=System.getenv("APLUS_DIRECTORY_TEST_DB");if(!name.matches("aplus_directory_test_[a-f0-9]{16}"))throw new IllegalStateException("Disposable database required");
            String url=resolve(ds.get("url"),"DB_URL","jdbc:postgresql://localhost:5432/aplus_kids");url=url.substring(0,url.lastIndexOf('/')+1)+name;
            return new DriverManagerDataSource(url,resolve(ds.get("username"),"DB_USERNAME","postgres"),resolve(ds.get("password"),"DB_PASSWORD",null));
        }
        static String resolve(Object value,String env,String fallback){String v=value==null?System.getenv().getOrDefault(env,fallback):value.toString();if(v!=null&&v.startsWith("${")&&v.endsWith("}")){String[] p=v.substring(2,v.length()-1).split(":",2);return System.getenv().getOrDefault(p[0],p.length>1?p[1]:null);}return v;}
        @Bean DataSourceTransactionManager transactionManager(DataSource ds){return new DataSourceTransactionManager(ds);}
        @Bean JdbcTemplate jdbc(DataSource ds){return new JdbcTemplate(ds);}
        @Bean DirectorySupport support(JdbcTemplate jdbc){return new DirectorySupport(jdbc);}
        @Bean DirectoryQueries queries(DirectorySupport db){return new DirectoryQueries(db);}
        @Bean DirectoryEdits edits(DirectorySupport db){return new DirectoryEdits(db);}
        @Bean AccountPermanentDeletionService permanent(){return mock(AccountPermanentDeletionService.class);}
        @Bean DirectoryAccountActions accounts(DirectorySupport db,AccountPermanentDeletionService permanent){return new DirectoryAccountActions(db,permanent,mock(KidsChampAdminService.class));}
        @Bean DirectoryApprovals approvals(DirectorySupport db,DirectoryEdits edits,DirectoryAccountActions accounts){return new DirectoryApprovals(db,edits,accounts);}
        @Bean BirthdayRequestsController birthday(DirectorySupport db){return new BirthdayRequestsController(db);}
    }
    @org.springframework.beans.factory.annotation.Autowired DirectorySupport db;
    @org.springframework.beans.factory.annotation.Autowired DirectoryQueries queries;
    @org.springframework.beans.factory.annotation.Autowired DirectoryEdits edits;
    @org.springframework.beans.factory.annotation.Autowired DirectoryApprovals approvals;
    @org.springframework.beans.factory.annotation.Autowired DirectoryAccountActions accountActions;
    @org.springframework.beans.factory.annotation.Autowired BirthdayRequestsController birthday;
    @org.springframework.beans.factory.annotation.Autowired AccountPermanentDeletionService permanent;
    DirectorySupport.Actor requester,approver;
    @BeforeEach void actors(){requester=createAdmin(false);approver=createAdmin(true);}
    Actor createAdmin(boolean superAdmin){UUID id=UUID.randomUUID();String suffix=id.toString();Long pk=db.jdbc.queryForObject("INSERT INTO users(public_id,account_holder_name,email,phone_e164,password_hash,status,email_verified_at,credentials_changed_at) VALUES(?,'Directory test administrator',?,?, 'NOT_A_LOGIN_HASH','ACTIVE',now(),now()) RETURNING id",Long.class,id,suffix+"@example.invalid","+"+Long.toUnsignedString(id.getMostSignificantBits()).substring(0,14));db.jdbc.update("INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE name=?",pk,superAdmin?"ROLE_SUPER_ADMIN":"ROLE_ADMIN");return db.actor(id);}
    UUID person(String name,String dob,int month,int day){UUID id=UUID.randomUUID();db.jdbc.update("INSERT INTO directory_people(id,full_name,birth_date,birth_month,birth_day) VALUES(?,?,?::date,?,?)",id,name,dob,month,day);return id;}
    Map<String,Object> profile(UUID id){var p=new LinkedHashMap<>(db.one("SELECT * FROM directory_people WHERE id=?",id));p.put("methods",db.rows("SELECT kind,value FROM directory_methods WHERE person_id=?",id));return p;}
    UUID request(String action,List<UUID> ids,Map<String,Object> payload){var selection=approvals.selection(requester,Map.of("ids",ids));return uuid(approvals.request(requester,Map.of("action",action,"reason","Reviewed in disposable integration test","selectionId",selection.get("id"),"payload",payload)).get("id"));}
    void approve(UUID id){approvals.decide(approver,id,Map.of("decision","APPROVE","reason","Independent review of test fixture"));assertTrue(approvals.work(id));}

    @Test void importedCountsFiltersAndMapReconcile(){
        var rows=queries.records(Map.of("filters",Map.of("source","IMPORTED"),"size",2));assertEquals(129286L,rows.get("total"));assertEquals(2,((List<?>)rows.get("records")).size());
        var stats=queries.analytics(Map.of("source","IMPORTED"));var summary=object(stats.get("summary"));assertEquals(81339L,summary.get("unknown_age"));assertEquals(56763L,summary.get("mapped_province"));
        long provinceTotal=((List<?>)stats.get("provinces")).stream().map(DirectorySupport::object).mapToLong(v->((Number)v.get("count")).longValue()).sum();assertEquals(summary.get("mapped_province"),provinceTotal);
        assertEquals(14008L,db.count("SELECT count(*) FROM directory_areas WHERE kind='GN'"));assertFalse(queries.places("Colombo","","").isEmpty());
        assertEquals(0L,queries.records(Map.of("filters",Map.of("search","%' OR 1=1 --"))).get("total"));
        assertTrue(((List<?>)queries.shared(Map.of("filters",Map.of("source","IMPORTED"),"field","phone")).get("groups")).size()>0);
        assertNotNull(queries.candidates(Map.of("filters",Map.of("source","IMPORTED"),"page",0)));
    }
    @Test void partialBirthdayYearBoundaryAndLeapPolicy(){
        UUID partial=person("Directory birthday fixture",null,1,2),known=person("Directory birthday fixture","2016-02-29",2,29);
        var f=DirectoryFilters.from(Map.of("birthday","NEXT7","search","Directory birthday fixture"),LocalDate.of(2026,12,29));
        assertEquals(1L,db.count("SELECT count(*) FROM directory_people r"+f.sql(),f.args().toArray()));
        assertEquals("2027-02-28",db.jdbc.queryForObject("SELECT directory_birthday_in_year(2,29,2027)::text",String.class));
        assertNull(db.one("SELECT birth_date FROM directory_people WHERE id=?",partial).get("birth_date"));
        var age=DirectoryFilters.from(Map.of("minAge","10","maxAge","10","search","Directory birthday fixture"),LocalDate.of(2026,11,14));assertEquals(1L,db.count("SELECT count(*) FROM directory_people r"+age.sql(),age.args().toArray()));
        assertEquals("2016-02-29",db.one("SELECT birth_date FROM directory_people WHERE id=?",known).get("birth_date"));
    }
    @Test void editableOverlayPreservesImportedBaselineAndRejectsStaleWrite(){
        UUID id=uuid(db.one("SELECT person_id FROM directory_sources WHERE source_type='IMPORTED' LIMIT 1").get("person_id"));String baseline=db.jdbc.queryForObject("SELECT original::text FROM directory_sources WHERE source_type='IMPORTED' AND person_id=?",String.class,id);
        var payload=profile(id);payload.put("full_name","Directory test corrected name");payload.put("reason","Correct spelling while preserving source");edits.edit(requester,id,payload);
        assertEquals(baseline,db.jdbc.queryForObject("SELECT original::text FROM directory_sources WHERE source_type='IMPORTED' AND person_id=?",String.class,id));
        assertThrows(ApiException.class,()->edits.edit(requester,id,payload));
        db.jdbc.queryForObject("SELECT directory_sync_source('IMPORTED',?)::text",String.class,id);assertEquals("Directory test corrected name",db.one("SELECT full_name FROM directory_people WHERE id=?",id).get("full_name"));
    }
    @Test void additionalFiltersAndLargeMergedContactSetsRemainEditable(){
        UUID id=person("Extended filter fixture","2016-02-29",2,29);
        db.jdbc.update("INSERT INTO directory_people(id,full_name) VALUES(?,'Extended filter fixture')",UUID.randomUUID());
        assertEquals(1L,queries.records(Map.of("filters",Map.of("search","Extended filter fixture","missingBirthday","true"))).get("total"));
        assertEquals(1L,queries.records(Map.of("filters",Map.of("search","Extended filter fixture","birthYearFrom","2016","birthYearTo","2016","activityMax","0"))).get("total"));
        assertEquals(129286L,queries.records(Map.of("filters",Map.of("source","IMPORTED","importYear","2026"))).get("total"));
        assertThrows(ApiException.class,()->DirectoryFilters.from(Map.of("birthYearFrom","2020","birthYearTo","2019")));
        assertThrows(ApiException.class,()->DirectoryFilters.from(Map.of("activityFrom","2026-02-02","activityTo","2026-01-01")));
        for(int i=0;i<13;i++)db.jdbc.update("INSERT INTO directory_methods(person_id,kind,value,original) VALUES(?,'PHONE',?,?)",id,"+9470"+String.format("%07d",i),"+9470"+String.format("%07d",i));
        var values=profile(id);values.put("reason","Preserve every contact inherited from a merge");edits.edit(requester,id,values);
        assertEquals(13L,db.count("SELECT count(*) FROM directory_methods WHERE person_id=?",id));
    }
    @Test void independentApprovalArchivesOnlyFrozenSelectionAndRestores(){
        UUID first=person("Frozen selection fixture",null,1,1),second=person("Frozen selection fixture",null,1,1);
        var selection=approvals.selection(requester,Map.of("allMatching",true,"filters",Map.of("search","Frozen selection fixture")));assertEquals(2L,selection.get("count"));
        UUID later=person("Frozen selection fixture",null,1,1);
        UUID id=uuid(approvals.request(requester,Map.of("action","ARCHIVE","selectionId",selection.get("id"),"reason","Freeze all matching IDs")).get("id"));
        assertThrows(ApiException.class,()->approvals.decide(requester,id,Map.of("decision","APPROVE","reason","Cannot approve own request")));
        assertEquals("ACTIVE",db.one("SELECT state FROM directory_people WHERE id=?",first).get("state"));approve(id);
        assertEquals("ARCHIVED",db.one("SELECT state FROM directory_people WHERE id=?",first).get("state"));assertEquals("ACTIVE",db.one("SELECT state FROM directory_people WHERE id=?",later).get("state"));
        assertFalse(approvals.work(id));UUID restore=request("RESTORE",List.of(first,second),Map.of());approve(restore);assertEquals("ACTIVE",db.one("SELECT state FROM directory_people WHERE id=?",first).get("state"));
    }
    @Test void changedVersionPreventsApprovalAndPendingRequestsCannotRun(){
        UUID person=person("Stale review fixture",null,1,1),id=request("ARCHIVE",List.of(person),Map.of());assertFalse(approvals.work(id));db.jdbc.update("UPDATE directory_people SET version=version+1 WHERE id=?",person);
        assertThrows(ApiException.class,()->approvals.decide(approver,id,Map.of("decision","APPROVE","reason","Stale fixture")));assertEquals("ACTIVE",db.one("SELECT state FROM directory_people WHERE id=?",person).get("state"));
    }
    @Test void mergeAndApprovedUndoPreserveSourcesAndDistinctMethods(){
        UUID a=person("Duplicate child fixture","2018-03-04",3,4),b=person("Duplicate child fixture",null,3,4);UUID sourceA=UUID.randomUUID(),sourceB=UUID.randomUUID();
        db.jdbc.update("INSERT INTO directory_sources(source_type,source_id,person_id,original) VALUES('IMPORTED',?,?,'{}'),('IMPORTED',?,?,'{}')",sourceA,a,sourceB,b);
        db.jdbc.update("INSERT INTO directory_methods(person_id,kind,value) VALUES(?,'PHONE','+94770000001'),(?,'PHONE','+94770000002')",a,b);
        UUID merge=request("MERGE",List.of(a,b),Map.of("survivorId",a,"values",profile(a),"comparedVersions",Map.of(a.toString(),0,b.toString(),0)));approve(merge);
        assertEquals(2L,db.count("SELECT count(*) FROM directory_sources WHERE person_id=?",a));assertEquals(2L,db.count("SELECT count(*) FROM directory_methods WHERE person_id=?",a));assertEquals("MERGED",db.one("SELECT state FROM directory_people WHERE id=?",b).get("state"));
        UUID event=uuid(db.one("SELECT id FROM directory_merges WHERE approval_id=?",merge).get("id"));UUID undo=uuid(approvals.request(requester,Map.of("action","UNDO_MERGE","reason","Reverse the reviewed fixture merge","payload",Map.of("mergeId",event))).get("id"));approve(undo);
        assertEquals(1L,db.count("SELECT count(*) FROM directory_sources WHERE person_id=?",a));assertEquals(1L,db.count("SELECT count(*) FROM directory_sources WHERE person_id=?",b));assertEquals("ACTIVE",db.one("SELECT state FROM directory_people WHERE id=?",b).get("state"));
    }
    @Test void siblingsWithSharedPhoneAreNotIdentityCandidates(){
        UUID a=person("Sibling fixture Alpha","2016-03-04",3,4),b=person("Sibling fixture Beta","2018-03-04",3,4);db.jdbc.update("INSERT INTO directory_methods(person_id,kind,value) VALUES(?,'PHONE','+94770000003'),(?,'PHONE','+94770000003')",a,b);
        assertTrue(queries.candidates(Map.of("filters",Map.of("search","Sibling fixture"))).isEmpty());
        assertEquals(1L,queries.shared(Map.of("filters",Map.of("search","Sibling fixture"),"field","phone")).get("total"));
    }
    @Test void repairsPreviewOriginalAndDoNotRewriteSource(){
        var match=queries.records(Map.of("filters",Map.of("source","IMPORTED","repair","SWAPPED_DISTRICT"),"size",1));assertTrue(((Number)match.get("total")).longValue()>0);
        UUID person=uuid(object(((List<?>)match.get("records")).getFirst()).get("id"));String raw=db.jdbc.queryForObject("SELECT original::text FROM directory_sources WHERE person_id=?",String.class,person);
        UUID id=request("LOCATION_REPAIR",List.of(person),Map.of("mode","SWAPPED_DISTRICT"));var detail=approvals.detail(id,0);assertNotNull(object(object(((List<?>)detail.get("targets")).getFirst()).get("snapshot")).get("proposal"));approve(id);
        assertEquals("CONFIRMED",db.one("SELECT location_status FROM directory_people WHERE id=?",person).get("location_status"));assertEquals(raw,db.jdbc.queryForObject("SELECT original::text FROM directory_sources WHERE person_id=?",String.class,person));
    }
    @Test void accountApprovalBindsDependenciesAndDoesNotAllowAdministratorRemoval(){
        UUID family=createAdmin(false).id();db.jdbc.update("DELETE FROM user_roles WHERE user_id=(SELECT id FROM users WHERE public_id=?)",family);
        UUID child=UUID.randomUUID();db.jdbc.update("INSERT INTO child_profiles(public_id,user_id,full_name,date_of_birth,gender,country_code,province,hometown) SELECT ?,id,'Family child fixture','2018-01-02','BOY','LK','Western','Colombo' FROM users WHERE public_id=?",child,family);
        var payload=Map.of("accounts",List.of(Map.of("accountType","REGISTERED","id",family)));
        UUID id=uuid(approvals.request(requester,Map.of("action","ACCOUNT_ARCHIVE","reason","Account dependency test","payload",payload)).get("id"));
        approve(id);assertEquals("DELETED",db.one("SELECT status FROM users WHERE public_id=?",family).get("status"));assertEquals(1L,db.count("SELECT count(*) FROM child_profiles WHERE public_id=?",child));
        assertThrows(ApiException.class,()->accountActions.prepare("ACCOUNT_PURGE",Map.of("accounts",List.of(Map.of("accountType","REGISTERED","id",approver.id())))));
    }
    @Test void profileCorrectionsAndComparisonsRejectAnOutdatedEditingScreen(){
        UUID a=person("Outdated comparison fixture","2018-03-04",3,4),b=person("Outdated comparison fixture",null,3,4);
        var values=profile(a);db.jdbc.update("UPDATE directory_people SET version=1 WHERE id=?",a);
        assertThrows(ApiException.class,()->request("EDIT",List.of(a),values));
        assertThrows(ApiException.class,()->request("MERGE",List.of(a,b),Map.of("survivorId",a,"values",values,"comparedVersions",Map.of(a.toString(),0,b.toString(),0))));
    }
    @Test void birthdaySubmissionPersistsPrivateImagesAndOneIdempotentActivityWithoutInventingBirthYear()throws Exception{
        var image=new java.awt.image.BufferedImage(2,2,java.awt.image.BufferedImage.TYPE_INT_RGB);var bytes=new java.io.ByteArrayOutputStream();javax.imageio.ImageIO.write(image,"png",bytes);
        var photo=new org.springframework.mock.web.MockMultipartFile("photos","test.png","image/png",bytes.toByteArray());var slip=new org.springframework.mock.web.MockMultipartFile("slip","slip.png","image/png",bytes.toByteArray());
        var day=LocalDate.now(ZONE).plusDays(2);Map<String,String> body=new LinkedHashMap<>(Map.of("requestKey",UUID.randomUUID().toString(),"fullName","Birthday fixture","phoneOne","0770000001","birthMonth",Integer.toString(day.getMonthValue()),"birthDay",Integer.toString(day.getDayOfMonth()),"requestedFor",day.toString(),"city","Colombo","age","6","consent","true","paymentMode","slip"));
        var first=object(birthday.submit(null,body,List.of(photo),slip));var repeated=object(birthday.submit(null,body,List.of(photo),slip));assertEquals(first,repeated);UUID id=uuid(first.get("id"));
        assertEquals(1L,db.count("SELECT count(*) FROM directory_activities WHERE person_id=? AND activity_type='BIRTHDAY'",id));assertEquals(2L,db.count("SELECT count(*) FROM birthday_request_media WHERE request_id=?",id));assertNull(db.one("SELECT birth_date FROM directory_people WHERE id=?",id).get("birth_date"));
        var bad=new org.springframework.mock.web.MockMultipartFile("photos","fake.png","image/png","<script>not an image</script>".getBytes());assertThrows(ApiException.class,()->birthday.read(bad,"PHOTO"));
    }
    @Test void anonymousAndOrdinaryAccountAccessToPrivateDirectoryIsRejected(){
        assertThrows(ApiException.class,()->db.actor((org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken)null));
        UUID family=createAdmin(false).id();db.jdbc.update("DELETE FROM user_roles WHERE user_id=(SELECT id FROM users WHERE public_id=?)",family);assertThrows(ApiException.class,()->db.actor(family));
    }
    @Test void permanentAccountDeletionRequiresIndependentApprovalAndBoundCodeThenRedactsLinkedCopies(){
        UUID family=createAdmin(false).id();db.jdbc.update("DELETE FROM user_roles WHERE user_id=(SELECT id FROM users WHERE public_id=?)",family);
        UUID child=UUID.randomUUID();db.jdbc.update("INSERT INTO child_profiles(public_id,user_id,full_name,date_of_birth,gender,country_code,province,hometown) SELECT ?,id,'Purge child fixture','2018-01-02','BOY','LK','Western','Colombo' FROM users WHERE public_id=?",child,family);
        UUID imported=uuid(db.one("SELECT source_id FROM directory_sources WHERE source_type='IMPORTED' LIMIT 1").get("source_id"));
        db.jdbc.update("UPDATE directory_sources SET person_id=? WHERE source_type='IMPORTED' AND source_id=?",child,imported);
        db.jdbc.update("UPDATE directory_people SET state='MERGED',merged_into=? WHERE id=?",child,imported);
        UUID approval=uuid(approvals.request(requester,Map.of("action","ACCOUNT_PURGE","reason","Review erasure of fixture family","payload",Map.of("accounts",List.of(Map.of("accountType","REGISTERED","id",family))))).get("id"));
        assertThrows(ApiException.class,()->accountActions.code(requester,approval));
        approvals.decide(approver,approval,Map.of("decision","APPROVE","reason","Independent erasure review"));assertFalse(approvals.work(approval));
        UUID confirmation=UUID.randomUUID();when(permanent.request(eq(approver.id()),anyList())).thenReturn(new AccountPermanentDeletionService.ConfirmationResponse(confirmation,1,"masked@example.invalid",Instant.now().plusSeconds(600)));
        accountActions.code(approver,approval);
        assertThrows(ApiException.class,()->accountActions.purge(approver,approval,Map.of("confirmationId",UUID.randomUUID(),"code","123456","confirmationPhrase","PERMANENT DELETE")));
        when(permanent.confirm(eq(approver.id()),any())).thenAnswer(call->{db.jdbc.update("DELETE FROM child_profiles WHERE public_id=?",child);db.jdbc.update("DELETE FROM users WHERE public_id=?",family);return new AccountPermanentDeletionService.PermanentDeletionResponse(1,0,1,0,0);});
        accountActions.purge(approver,approval,Map.of("confirmationId",confirmation,"code","123456","confirmationPhrase","PERMANENT DELETE"));
        assertEquals("ERASED",db.one("SELECT state FROM directory_people WHERE id=?",child).get("state"));assertEquals(2L,db.count("SELECT count(*) FROM directory_erasure_tombstones WHERE approval_id=?",approval));
        assertEquals("ERASED",db.one("SELECT state FROM directory_people WHERE id=?",imported).get("state"));assertEquals(0L,db.count("SELECT count(*) FROM directory_methods WHERE person_id IN (?,?)",child,imported));
        assertNull(db.one("SELECT full_name FROM imported_child_records WHERE public_id=?",imported).get("full_name"));assertEquals(0L,db.count("SELECT count(*) FROM legacy_contact_import_rows WHERE record_id=(SELECT id FROM imported_child_records WHERE public_id=?) AND raw_cells<>'{}'::jsonb",imported));
    }
}
