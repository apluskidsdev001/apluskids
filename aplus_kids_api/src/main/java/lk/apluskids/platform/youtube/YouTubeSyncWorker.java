package lk.apluskids.platform.youtube;

import static lk.apluskids.platform.youtube.YouTubeModels.*;
import static lk.apluskids.platform.youtube.YouTubeStore.*;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** One bounded page per lease. All metadata changes and the resume cursor commit atomically. */
@Service
public class YouTubeSyncWorker {
    private final YouTubeJobs jobs;private final YouTubeStore store;private final YouTubeCatalogWriter writer;private final YouTubeIntegrationService integration;private final TransactionTemplate tx;
    public YouTubeSyncWorker(YouTubeJobs jobs,YouTubeStore store,YouTubeCatalogWriter writer,YouTubeIntegrationService integration,TransactionTemplate tx){this.jobs=jobs;this.store=store;this.writer=writer;this.integration=integration;this.tx=tx;}
    public boolean tick(){
        ClaimedJob job=jobs.claim(UUID.randomUUID());if(job==null)return false;
        try{step(job);}catch(YouTubeDataClient.Failure failure){boolean retry=failure.retryable()&&(failure.quota()||job.attempts()<10);jobs.fail(job,failure.code(),failure.getMessage(),retry,nextRetry(job.attempts(),failure.quota()));}
        catch(Exception error){jobs.fail(job,"SYNC_UNAVAILABLE","Synchronization could not complete this page. Check backend configuration and retry the saved job.",job.attempts()<10,nextRetry(job.attempts(),false));}
        return true;
    }
    void step(ClaimedJob job){
        Channel channel=store.channel(job.channelId());if(!channel.enabled())throw new YouTubeDataClient.Failure("CHANNEL_DISABLED","The channel was disabled. Enable it and retry this job.",false,false);
        JsonNode cursor=parse(job.cursor());String phase=cursor.path("phase").asText("uploads");
        if(cursor.isEmpty() && List.of("METADATA","AVAILABILITY","HISTORY").contains(job.mode()))writer.channelMetadata(channel,call(job,channel,"channels",Map.of("part","snippet","id",channel.id())));
        if("playlistList".equals(phase)){playlistList(job,channel,cursor);return;}
        if("playlistMembers".equals(phase)){playlistMembers(job,channel,cursor);return;}
        if("PLAYLISTS".equals(job.mode())){playlistList(job,channel,JSON.createObjectNode());return;}
        if(List.of("METADATA","AVAILABILITY","VIDEO").contains(job.mode())){refresh(job,channel,cursor);return;}
        Map<String,String> params=new LinkedHashMap<>(Map.of("part","contentDetails","playlistId",channel.uploadsPlaylistId(),"maxResults","50"));params.put("pageToken",cursor.path("pageToken").asText(""));
        JsonNode uploads=call(job,channel,"playlistItems",params);List<String> ids=ids(uploads);boolean known=ids.stream().anyMatch(writer::known);
        JsonNode videos=ids.isEmpty()?JSON.createObjectNode().set("items",JSON.createArrayNode()):videoDetails(job,channel,ids);
        String token=uploads.path("nextPageToken").asText("");boolean done=token.isBlank()||("NEW".equals(job.mode())&&known);
        Map<String,Object> next=new LinkedHashMap<>();next.put("phase",done&&"HISTORY".equals(job.mode())?"playlistList":"uploads");next.put("pageToken",done?"":token);
        boolean finished=done&&!"HISTORY".equals(job.mode());commit(job,next,finished,()->writer.videos(channel,ids,videos));
    }
    private void refresh(ClaimedJob job,Channel channel,JsonNode cursor){
        List<String> ids="VIDEO".equals(job.mode())?List.of(job.videoId()):writer.videoIds(channel.id(),cursor.path("after").asText(""));
        if(ids.isEmpty()){boolean playlists="AVAILABILITY".equals(job.mode());commit(job,Map.of("phase",playlists?"playlistList":"done"),!playlists,()->new Batch(0,0,0));return;}
        JsonNode response=videoDetails(job,channel,ids);commit(job,Map.of("phase","metadata","after",ids.getLast()),"VIDEO".equals(job.mode()),()->writer.videos(channel,ids,response));
    }
    private void playlistList(ClaimedJob job,Channel channel,JsonNode cursor){
        Map<String,String> params=new LinkedHashMap<>(Map.of("part","snippet","channelId",channel.id(),"maxResults","50"));params.put("pageToken",cursor.path("pageToken").asText(""));
        JsonNode response=call(job,channel,"playlists",params);String token=response.path("nextPageToken").asText("");
        commit(job,token.isBlank()?Map.of("phase","playlistMembers","after",""):Map.of("phase","playlistList","pageToken",token),false,()->{writer.playlists(channel,response);return new Batch(0,0,0);});
    }
    private void playlistMembers(ClaimedJob job,Channel channel,JsonNode cursor){
        String playlist=cursor.path("playlist").asText("");if(playlist.isBlank())playlist=writer.nextPlaylist(channel.id(),cursor.path("after").asText(""));
        if(playlist.isBlank()){commit(job,Map.of("phase","done"),true,()->new Batch(0,0,0));return;}
        Map<String,String> params=new LinkedHashMap<>(Map.of("part","snippet,contentDetails","playlistId",playlist,"maxResults","50"));params.put("pageToken",cursor.path("pageToken").asText(""));
        JsonNode response;
        try{response=call(job,channel,"playlistItems",params);}
        catch(YouTubeDataClient.Failure failure){
            if(!"YOUTUBE_RESOURCE_NOT_FOUND".equals(failure.code()))throw failure;
            String missing=playlist;
            commit(job,Map.of("phase","playlistMembers","after",missing),false,()->{writer.playlistMembers(channel,missing,JSON.createObjectNode().set("items",JSON.createArrayNode()),job.id(),true);return new Batch(0,0,0);});
            return;
        }
        String token=response.path("nextPageToken").asText("");String current=playlist;
        Map<String,Object> next=token.isBlank()?Map.of("phase","playlistMembers","after",current):Map.of("phase","playlistMembers","playlist",current,"pageToken",token);
        commit(job,next,false,()->{writer.playlistMembers(channel,current,response,job.id(),token.isBlank());return new Batch(0,0,0);});
    }
    private JsonNode videoDetails(ClaimedJob job,Channel channel,List<String> ids){return call(job,channel,"videos",Map.of("part","snippet,contentDetails,statistics,status","id",String.join(",",ids)));}
    private JsonNode call(ClaimedJob job,Channel channel,String resource,Map<String,String> params){return integration.request(channel.apiConfigurationId(),resource,params,job);}
    private void commit(ClaimedJob job,Object cursor,boolean finished,java.util.function.Supplier<Batch> changes){tx.executeWithoutResult(status->{if(!jobs.owns(job))return;Batch batch=changes.get();jobs.advance(job,cursor,batch,finished);});}
    static List<String> ids(JsonNode page){List<String> ids=new ArrayList<>();for(JsonNode item:page.path("items")){String id=item.path("contentDetails").path("videoId").asText();if(id.matches("[A-Za-z0-9_-]{11}")&&!ids.contains(id))ids.add(id);}return ids;}
    static Instant nextRetry(int attempts,boolean quota){if(quota)return ZonedDateTime.now(ZoneId.of("America/Los_Angeles")).toLocalDate().plusDays(1).atStartOfDay(ZoneId.of("America/Los_Angeles")).plusMinutes(1).toInstant();return Instant.now().plusSeconds(Math.min(21600,30L*(1L<<Math.min(attempts,10)))+ThreadLocalRandom.current().nextInt(15));}
    public void scheduleDue(){
        Settings settings=store.settings();if(!settings.enabled())return;Instant now=Instant.now();
        List<UUID> usable=store.configurations().stream().filter(c->c.enabled()&&!"REJECTED".equals(c.connectionStatus())).map(Configuration::id).toList();
        for(Channel channel:store.channels())if(channel.enabled()&&usable.contains(channel.apiConfigurationId())){
            if(!channel.initialImportComplete())jobs.enqueue(channel.id(),"HISTORY",null);
            else if(expired(channel.lastNewSyncAt(),Duration.ofMinutes(settings.newVideoIntervalMinutes()),now))jobs.enqueue(channel.id(),"NEW",null);
            else if(expired(channel.lastMetadataSyncAt(),Duration.ofHours(settings.metadataIntervalHours()),now))jobs.enqueue(channel.id(),"METADATA",null);
            else if(expired(channel.lastAvailabilitySyncAt(),Duration.ofHours(settings.availabilityIntervalHours()),now))jobs.enqueue(channel.id(),"AVAILABILITY",null);
        }
    }
    static boolean expired(Instant last,Duration interval,Instant now){return last==null||!last.plus(interval).isAfter(now);}
}
