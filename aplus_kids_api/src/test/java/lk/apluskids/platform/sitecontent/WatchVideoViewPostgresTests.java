package lk.apluskids.platform.sitecontent;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.*;
import java.util.concurrent.*;
import lk.apluskids.platform.youtube.*;
import lk.apluskids.platform.youtube.YouTubeModels.Channel;
import lk.apluskids.platform.common.error.ApiException;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
@EnabledIfEnvironmentVariable(named="YOUTUBE_TEST_DB_URL",matches="jdbc:postgresql://127\\.0\\.0\\.1:[0-9]+/aplus_youtube_test(?:_[a-z0-9]+)?")
class WatchVideoViewPostgresTests {
    @Test void concurrentPlaybackStartsAreAtomicAndKidsStatusChangeClearsTracking()throws Exception{
        var ds=new DriverManagerDataSource(System.getenv("YOUTUBE_TEST_DB_URL"),"youtube_test","");Flyway.configure().dataSource(ds).cleanDisabled(true).load().migrate();var jdbc=new JdbcTemplate(ds);var store=new YouTubeStore(jdbc);UUID config=UUID.randomUUID();store.saveKey(config,"Counter test","unused-test-ciphertext","test",false,50);
        String channelId="UC"+UUID.randomUUID().toString().replace("-","").substring(0,22),id="v"+UUID.randomUUID().toString().replace("-","").substring(0,10);store.connect(new Channel(channelId,"Test","","","uploads",config,true,true,true,"","",false,null,null,null));jdbc.update("INSERT INTO youtube_videos(id,channel_id,title,made_for_kids,embeddable) VALUES (?,?,?,false,true)",id,channelId,"Counter test");jdbc.update("INSERT INTO youtube_video_overrides(video_id,published) VALUES (?,true)",id);
        var repository=new WatchVideoViewRepository(jdbc);var service=new WatchVideoViewService(mock(PublishedSiteContentRepository.class),repository,store);ExecutorService pool=Executors.newFixedThreadPool(8);
        try{List<Future<Long>> calls=new ArrayList<>();for(int n=0;n<100;n++)calls.add(pool.submit(()->service.recordStart(id)));Set<Long> results=new HashSet<>();for(var call:calls)results.add(call.get(20,TimeUnit.SECONDS));assertEquals(100,results.size());assertEquals(100L,service.totals(id).get(id));}finally{pool.shutdownNow();}
        jdbc.update("UPDATE youtube_videos SET made_for_kids=true WHERE id=?",id);new YouTubeCatalogWriter(jdbc).purgeExpiredMetadata();assertThrows(ApiException.class,()->service.recordStart(id));assertTrue(service.totals(id).isEmpty());assertEquals(0,jdbc.queryForObject("SELECT count(*) FROM watch_video_view_totals WHERE youtube_video_id=?",Integer.class,id));
    }
}
