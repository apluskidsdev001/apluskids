package lk.apluskids.platform.youtube;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static lk.apluskids.platform.youtube.YouTubeModels.*;
import static lk.apluskids.platform.youtube.YouTubeStore.*;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.sql.DataSource;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Runs only against an explicitly named disposable, loopback database; never the application's normal datasource. */
@EnabledIfEnvironmentVariable(named="YOUTUBE_TEST_DB_URL",matches="jdbc:postgresql://127\\.0\\.0\\.1:[0-9]+/aplus_youtube_test(?:_[a-z0-9]+)?")
class YouTubePostgresTests {
    static JdbcTemplate jdbc;static DataSource ds;
    YouTubeStore store;YouTubeJobs jobs;YouTubeCatalogWriter writer;YouTubeSyncWorker worker;YouTubeDataClient client;YouTubeIntegrationService integration;Channel channel;UUID configuration;
    @BeforeAll static void migrationsPreserveExistingRows(){
        ds=new DriverManagerDataSource(System.getenv("YOUTUBE_TEST_DB_URL"),"youtube_test","");jdbc=new JdbcTemplate(ds);
        Flyway.configure().dataSource(ds).target("60").cleanDisabled(true).load().migrate();
        Map<String,String> before=snapshot();Flyway flyway=Flyway.configure().dataSource(ds).cleanDisabled(true).load();flyway.migrate();flyway.validate();assertEquals("65",flyway.info().current().getVersion().toString());assertEquals(before,snapshot(before.keySet()));
    }
    @BeforeEach void setup(){
        store=new YouTubeStore(jdbc);jobs=new YouTubeJobs(jdbc);writer=new YouTubeCatalogWriter(jdbc);client=mock(YouTubeDataClient.class);var cipher=new YouTubeKeyCipher(Base64.getEncoder().encodeToString(new byte[32]));
        integration=new YouTubeIntegrationService(store,jobs,cipher,client,mock(KidsChampAdminService.class));worker=new YouTubeSyncWorker(jobs,store,writer,integration,new TransactionTemplate(new DataSourceTransactionManager(ds)));
        configuration=UUID.randomUUID();store.saveKey(configuration,"Automated test",cipher.encrypt("synthetic_test_key_123456789"),"6789",true,9000);
        channel=new Channel("UC"+UUID.randomUUID().toString().replace("-","").substring(0,22),"සිංහල channel","@test","","uploads-"+configuration,configuration,true,true,true,"","",false,null,null,null);store.connect(channel);
        when(client.get(anyString(),anyMap(),anyString())).thenAnswer(invocation->{String resource=invocation.getArgument(0);Map<String,String> params=invocation.getArgument(1);if(resource.equals("channels"))return parse(json(Map.of("items",List.of(Map.of("id",channel.id(),"snippet",Map.of("title",channel.name()))))));if(resource.equals("playlists"))return parse("{\"items\":[]}");if(resource.equals("playlistItems")){List<Map<String,Object>> items=new ArrayList<>();boolean second=params.containsKey("pageToken")&&!params.get("pageToken").isBlank();for(int n=second?50:0;n<(second?53:50);n++)items.add(Map.of("contentDetails",Map.of("videoId",id(n))));Map<String,Object> body=new HashMap<>();body.put("items",items);if(!second)body.put("nextPageToken","page-two");return parse(json(body));}List<JsonNode> videos=Arrays.stream(params.get("id").split(",")).map(id->video(channel,id,"Original "+id,false)).toList();return parse(json(Map.of("items",videos)));});
    }
    @Test void historicalPaginationRestartRecoveryDuplicatesAndManualOverrides(){
        UUID job=jobs.enqueue(channel.id(),"HISTORY",null);assertEquals(job,jobs.enqueue(channel.id(),"HISTORY",null));assertTrue(worker.tick());assertEquals(50,count());
        store.override(id(0),new OverrideRequest(null,true,true,2,null,null,"අපේ කතාව",null,"Short",null));
        ClaimedJob interrupted=jobs.claim(UUID.randomUUID());assertNotNull(interrupted);jdbc.update("UPDATE youtube_sync_jobs SET lease_until=now()-interval '1 second' WHERE id=?",job);drain(job);
        assertEquals(53,count());assertTrue(store.channel(channel.id()).initialImportComplete());assertTrue(store.video(id(0),true).hidden());assertEquals("අපේ කතාව",store.video(id(0),true).title());assertEquals("Short",store.video(id(0),true).type());assertEquals(52,store.videos(query("",channel.id(),"latest",0,48),false).total());
        UUID again=jobs.enqueue(channel.id(),"HISTORY",null);drain(again);assertEquals(53,count());assertTrue(store.video(id(0),true).hidden());assertEquals("අපේ කතාව",store.video(id(0),true).title());
        when(client.get(eq("playlistItems"),anyMap(),anyString())).thenReturn(parse(json(Map.of("items",List.of(Map.of("contentDetails",Map.of("videoId",id(53))),Map.of("contentDetails",Map.of("videoId",id(0))))))));UUID newest=jobs.enqueue(channel.id(),"NEW",null);drain(newest);assertEquals(54,count());assertTrue(store.video(id(0),true).hidden());
    }
    @Test void changesMissingPrivateEmbeddingKidsAndRetentionAreEnforced(){
        writer.videos(channel,List.of(id(0),id(1),id(2)),parse(json(Map.of("items",List.of(video(channel,id(0),"කතාව updated",false),video(channel,id(1),"Kids",true),video(channel,id(2),"Private",false))))));
        assertTrue(store.trackable(id(0)));assertFalse(store.trackable(id(1)));writer.videos(channel,List.of(id(2)),parse("{\"items\":[]}"));assertEquals("UNAVAILABLE",store.video(id(2),true).availability());
        JsonNode privateVideo=video(channel,id(1),"Private",true);((com.fasterxml.jackson.databind.node.ObjectNode)privateVideo.path("status")).put("privacyStatus","private");writer.videos(channel,List.of(id(1)),parse(json(Map.of("items",List.of(privateVideo)))));assertFalse(store.trackable(id(1)));assertEquals("PRIVATE",store.video(id(1),true).availability());
        jdbc.update("UPDATE youtube_videos SET metadata_checked_at=now()-interval '31 days' WHERE channel_id=?",channel.id());assertEquals(0,store.videos(query("",channel.id(),"latest",0,20),false).total());writer.purgeExpiredMetadata();assertEquals("",store.video(id(0),true).title());assertEquals("STALE",store.video(id(0),true).availability());assertEquals(3,count());
    }
    @Test void transientAndQuotaFailuresHaveDurableBackoff(){
        when(client.get(eq("channels"),anyMap(),anyString())).thenThrow(new YouTubeDataClient.Failure("YOUTUBE_TEMPORARY_FAILURE","Temporary test failure",true,false));UUID job=jobs.enqueue(channel.id(),"HISTORY",null);worker.tick();assertEquals("RETRY",status(job));assertTrue(jdbc.queryForObject("SELECT next_attempt_at>now() FROM youtube_sync_jobs WHERE id=?",Boolean.class,job));assertEquals("{}",jdbc.queryForObject("SELECT cursor::text FROM youtube_sync_jobs WHERE id=?",String.class,job));
        when(client.get(eq("channels"),anyMap(),anyString())).thenReturn(parse(json(Map.of("items",List.of(Map.of("id",channel.id(),"snippet",Map.of("title",channel.name())))))));jdbc.update("UPDATE youtube_sync_jobs SET next_attempt_at=now() WHERE id=?",job);drain(job);
        store.updateConfiguration(configuration,true,50);while(store.reserveQuota(configuration)){}UUID quotaJob=jobs.enqueue(channel.id(),"NEW",null);worker.tick();assertEquals("LOCAL_QUOTA_EXHAUSTED",jdbc.queryForObject("SELECT last_error_code FROM youtube_sync_jobs WHERE id=?",String.class,quotaJob));assertEquals("RETRY",status(quotaJob));
        jdbc.update("UPDATE youtube_sync_jobs SET status='FAILED' WHERE id=?",quotaJob);
    }
    @Test void databaseSearchPaginationAndPlaylistsUseOnlyVisibleChannelMembers(){
        writer.videos(channel,List.of(id(0),id(1)),parse(json(Map.of("items",List.of(video(channel,id(0),"සිංහල Stories",false),video(channel,id(1),"Science learning",false))))));
        assertEquals(1,store.videos(query("සිංහල Stories",channel.id(),"views",0,1),false).total());assertEquals(2,store.videos(query("",channel.id(),"oldest",0,1),false).totalPages());assertEquals(1,store.videos(query("",channel.id(),"latest",1,1),false).items().size());
        String playlist="PL"+configuration;writer.playlists(channel,parse(json(Map.of("items",List.of(Map.of("id",playlist,"snippet",Map.of("channelId",channel.id(),"title","Stories","description","Full playlist")))))));writer.playlistMembers(channel,playlist,parse(json(Map.of("items",List.of(Map.of("contentDetails",Map.of("videoId",id(0)),"snippet",Map.of("position",0)))))),UUID.randomUUID(),true);
        Query q=new Query("",channel.id(),"",playlist,"","","latest","","",0,20);assertEquals(1,store.videos(q,false).total());store.override(id(0),new OverrideRequest(null,true,null,null,null,null,null,null,null,null));assertEquals(0,store.videos(q,false).total());
    }
    @Test void multipleChannelsAreIsolatedAndDisabledChannelsNeverRepublishLegacyContent(){
        Channel other=new Channel("UC"+UUID.randomUUID().toString().replace("-","").substring(0,22),"Other","","","other-uploads",configuration,true,true,true,"","",false,null,null,null);store.connect(other);
        writer.videos(channel,List.of(id(0)),parse(json(Map.of("items",List.of(video(channel,id(0),"First",false))))));String otherId="z"+UUID.randomUUID().toString().replace("-","").substring(0,10);writer.videos(other,List.of(otherId),parse(json(Map.of("items",List.of(video(other,otherId,"Second",false))))));
        assertEquals(1,store.videos(query("",other.id(),"latest",0,20),false).total());assertTrue(store.configured());store.updateChannel(other.id(),new ChannelUpdate(configuration,false,false,true,""),"");assertEquals(0,store.videos(query("",other.id(),"latest",0,20),false).total());assertTrue(store.configured());
    }
    @Test void claimedJobsCannotOverlapAndOldWorkerCannotOwnRecoveredLease(){UUID job=jobs.enqueue(channel.id(),"NEW",null);ClaimedJob first=jobs.claim(UUID.randomUUID());assertNotNull(first);assertNull(jobs.claim(UUID.randomUUID()));jdbc.update("UPDATE youtube_sync_jobs SET lease_until=now()-interval '1 minute' WHERE id=?",job);ClaimedJob next=jobs.claim(UUID.randomUUID());assertNotNull(next);assertFalse(jobs.owns(first));assertTrue(jobs.owns(next));jdbc.update("UPDATE youtube_sync_jobs SET status='FAILED' WHERE id=?",job);}
    @Test void manualRequestsQueueBehindCurrentWorkInsteadOfBeingDiscarded(){UUID history=jobs.enqueue(channel.id(),"HISTORY",null);ClaimedJob current=jobs.claim(UUID.randomUUID());UUID refresh=jobs.enqueue(channel.id(),"VIDEO","test0000001");assertNotEquals(history,refresh);assertEquals(refresh,jobs.enqueue(channel.id(),"VIDEO","test0000001"));assertNull(jobs.claim(UUID.randomUUID()));jdbc.update("UPDATE youtube_sync_jobs SET status='FAILED' WHERE id=?",history);ClaimedJob next=jobs.claim(UUID.randomUUID());assertEquals(refresh,next.id());assertEquals("test0000001",next.videoId());jdbc.update("UPDATE youtube_sync_jobs SET status='FAILED' WHERE id=?",refresh);assertNotNull(current);assertNotNull(integration.dashboard());}
    private long count(){return jdbc.queryForObject("SELECT count(*) FROM youtube_videos WHERE channel_id=?",Long.class,channel.id());}
    private void drain(UUID job){for(int n=0;n<20&&!status(job).equals("SUCCEEDED");n++)assertTrue(worker.tick());assertEquals("SUCCEEDED",status(job));}
    private String status(UUID job){return jdbc.queryForObject("SELECT status FROM youtube_sync_jobs WHERE id=?",String.class,job);}
    private String id(int n){return "t"+configuration.toString().replace("-","").substring(0,6)+String.format("%04d",n);}
    static JsonNode video(Channel c,String id,String title,boolean kids){return parse(json(Map.of("id",id,"snippet",Map.of("channelId",c.id(),"channelTitle",c.name(),"title",title,"description","Full Unicode විස්තර for "+title,"publishedAt","2026-11-01T10:00:00Z","thumbnails",Map.of("high",Map.of("url","https://i.ytimg.com/vi/"+id+"/hqdefault.jpg")),"tags",List.of("සිංහල","education")),"contentDetails",Map.of("duration","PT10M5S","caption","true"),"statistics",Map.of("viewCount","123"),"status",Map.of("privacyStatus","public","embeddable",true,"madeForKids",kids))));}
    static Query query(String search,String channel,String sort,int page,int size){return new Query(search,channel,"","","","",sort,"","",page,size);}
    static Map<String,String> snapshot(){return snapshot(new HashSet<>(jdbc.queryForList("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'flyway_schema_history'",String.class)));}
    static Map<String,String> snapshot(Set<String> tables){Map<String,String> result=new TreeMap<>();for(String table:tables){if(!table.matches("[a-z_]+"))throw new IllegalArgumentException();result.put(table,jdbc.queryForObject("SELECT md5(COALESCE(string_agg(row_to_json(t)::text,'' ORDER BY row_to_json(t)::text),'')) FROM \""+table+"\" t",String.class));}return result;}
}
