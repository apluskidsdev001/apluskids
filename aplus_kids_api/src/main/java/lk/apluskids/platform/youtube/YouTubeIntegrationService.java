package lk.apluskids.platform.youtube;

import static lk.apluskids.platform.youtube.YouTubeModels.*;
import static lk.apluskids.platform.youtube.YouTubeStore.*;
import com.fasterxml.jackson.databind.JsonNode;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.Duration;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class YouTubeIntegrationService {
    @org.springframework.beans.factory.annotation.Value("${aplus.background-work.enabled:true}") private boolean backgroundWorkEnabled=true;
    @org.springframework.beans.factory.annotation.Autowired(required=false) private YouTubeAutoClassifier autoClassifier;
    @org.springframework.beans.factory.annotation.Autowired(required=false) private YouTubeCatalogCache catalogCache;
    private final YouTubeStore store;private final YouTubeJobs jobs;private final YouTubeKeyCipher cipher;private final YouTubeDataClient client;private final KidsChampAdminService audit;
    public YouTubeIntegrationService(YouTubeStore store,YouTubeJobs jobs,YouTubeKeyCipher cipher,YouTubeDataClient client,KidsChampAdminService audit){this.store=store;this.jobs=jobs;this.cipher=cipher;this.client=client;this.audit=audit;}
    public Dashboard dashboard(){
        List<Channel> channels=store.channels();Settings settings=store.settings();
        Instant next=settings.enabled()&&backgroundWorkEnabled?channels.stream().filter(Channel::enabled).map(c->due(c,settings)).min(Comparator.naturalOrder()).orElse(null):null;
        return new Dashboard(cipher.configured(),backgroundWorkEnabled,store.configurations(),channels,settings,jobs.count("TRUE"),jobs.count(PUBLIC),jobs.count("o.hidden"),jobs.count("v.created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Colombo') AT TIME ZONE 'Asia/Colombo'"),jobs.failedCount(),jobs.quotaToday(),jobs.lastSuccess(),next,jobs.jobs(0,100,true).items());
    }
    public void test(String key){validateKey(key);try{client.testKey(key);}catch(YouTubeDataClient.Failure failure){throw apiFailure(failure);}}
    public UUID saveKey(UUID id,KeyRequest request,UUID actor){
        if(request==null)throw bad("YOUTUBE_KEY_INVALID","Enter an API key.");
        String label=empty(request.label()).strip();if(label.isBlank()||label.length()>120)throw bad("YOUTUBE_LABEL_INVALID","Enter a label of at most 120 characters.");
        int quota=request.dailyQuotaLimit()==null?9000:request.dailyQuotaLimit();validateQuota(quota);
        if(id!=null)store.key(id);
        // Encryptability and remote validation run outside a DB transaction so external network I/O never holds a connection pool slot.
        validateKey(request.apiKey());String encrypted=cipher.encrypt(request.apiKey());test(request.apiKey());
        UUID saved=id==null?UUID.randomUUID():id;store.saveKey(saved,label,encrypted,request.apiKey().substring(request.apiKey().length()-4),!Boolean.FALSE.equals(request.enabled()),quota);
        audit(actor,id==null?"YOUTUBE_KEY_ADDED":"YOUTUBE_KEY_REPLACED",saved,"API configuration validated and saved; secret omitted.");return saved;
    }
    @org.springframework.transaction.annotation.Transactional
    public void configure(UUID id,ConfigurationUpdate request,UUID actor){validateQuota(request.dailyQuotaLimit());store.updateConfiguration(id,request.enabled(),request.dailyQuotaLimit());audit(actor,"YOUTUBE_CONFIGURATION_UPDATED",id,"Enabled and quota settings updated.");}
    @org.springframework.transaction.annotation.Transactional
    public void deleteKey(UUID id,UUID actor){store.deleteConfiguration(id);audit(actor,"YOUTUBE_CONFIGURATION_DELETED",id,"Unused API configuration deleted.");}
    public Channel connect(ChannelRequest request,UUID actor){
        if(request==null||request.apiConfigurationId()==null)throw bad("YOUTUBE_CHANNEL_INVALID","Choose an API configuration and channel.");
        Map<String,String> params=new LinkedHashMap<>(resolveChannelInput(request.input()));params.put("part","snippet,contentDetails");
        JsonNode data;try{data=request(request.apiConfigurationId(),"channels",params,null);}catch(YouTubeDataClient.Failure failure){throw apiFailure(failure);}
        JsonNode item=data.path("items").path(0);String id=item.path("id").asText(),uploads=item.path("contentDetails").path("relatedPlaylists").path("uploads").asText();
        if(!id.matches("UC[A-Za-z0-9_-]{22}")||uploads.isBlank())throw bad("YOUTUBE_CHANNEL_NOT_FOUND","No accessible public channel was found. Use its channel ID or @handle.");
        String category=empty(request.defaultCategoryId()),categoryName=categoryName(category);JsonNode snippet=item.path("snippet");
        Channel channel=new Channel(id,snippet.path("title").asText(),snippet.path("customUrl").asText(),thumbnail(snippet.path("thumbnails")),uploads,request.apiConfigurationId(),!Boolean.FALSE.equals(request.enabled()),!Boolean.FALSE.equals(request.publicVisible()),!Boolean.FALSE.equals(request.autoPublish()),category,categoryName,false,null,null,null);
        store.connect(channel);if(catalogCache!=null)catalogCache.invalidateAll();audit(actor,"YOUTUBE_CHANNEL_CONNECTED",null,"Channel "+id+" connected.");return store.channel(id);
    }
    public void updateChannel(String id,ChannelUpdate request,UUID actor){store.updateChannel(id,request,categoryName(empty(request.defaultCategoryId())));if(catalogCache!=null)catalogCache.invalidateAll();audit(actor,"YOUTUBE_CHANNEL_UPDATED",null,"Channel "+id+" settings updated.");}
    public void settings(Settings settings,UUID actor){
        if(!List.of(1,5,10,15,30,60).contains(settings.newVideoIntervalMinutes())||settings.metadataIntervalHours()<1||settings.metadataIntervalHours()>168||settings.availabilityIntervalHours()<1||settings.availabilityIntervalHours()>168)throw bad("YOUTUBE_SETTINGS_INVALID","Choose an allowed upload interval and refresh intervals between 1 and 168 hours.");
        store.settings(settings);audit(actor,"YOUTUBE_SYNC_SETTINGS_UPDATED",null,"Synchronization schedule updated.");
    }
    public UUID sync(String channelId,String mode,UUID actor){
        Channel channel=store.channel(channelId);if(!channel.enabled())throw bad("YOUTUBE_CHANNEL_DISABLED","Enable this channel before synchronizing.");
        if(!List.of("NEW","HISTORY","METADATA","AVAILABILITY","PLAYLISTS").contains(empty(mode)))throw bad("YOUTUBE_SYNC_MODE_INVALID","Choose a valid synchronization mode.");
        UUID id=jobs.enqueue(channelId,!channel.initialImportComplete()&&"NEW".equals(mode)?"HISTORY":mode,null);audit(actor,"YOUTUBE_SYNC_QUEUED",id,"Channel "+channelId+"; mode "+mode+".");return id;
    }
    public UUID refreshVideo(String id,UUID actor){Video video=store.video(id,true);UUID job=jobs.enqueue(video.channelId(),"VIDEO",id);audit(actor,"YOUTUBE_VIDEO_REFRESH_QUEUED",job,"Video "+id+".");return job;}
    @org.springframework.transaction.annotation.Transactional
    public void override(String id,OverrideRequest request,UUID actor){store.override(id,request);if(catalogCache!=null)catalogCache.invalidateAll();audit(actor,"YOUTUBE_VIDEO_UPDATED",null,"Video "+id+" website settings updated.");}
    @org.springframework.transaction.annotation.Transactional
    public void bulk(BulkOverride request,UUID actor){store.bulkOverride(request);if(catalogCache!=null)catalogCache.invalidateAll();audit(actor,"YOUTUBE_VIDEOS_UPDATED",null,request.videoIds().size()+" video website settings updated.");}
    @org.springframework.transaction.annotation.Transactional
    public YouTubeAutoClassifier.ReclassifyResult reclassifyAll(UUID actor){
        if(autoClassifier==null)throw bad("CLASSIFIER_UNAVAILABLE","Auto-classifier is unavailable.");
        var result=autoClassifier.reclassifyAllAutomatic();
        if(catalogCache!=null)catalogCache.invalidateAll();
        audit(actor,"YOUTUBE_VIDEOS_RECLASSIFIED",null,"Auto-classified "+result.scanned()+" videos ("+result.shorts()+" Shorts, "+result.trailers()+" Trailers, "+result.programs()+" Programs).");
        return result;
    }
    public void retry(UUID id,UUID actor){jobs.retry(id);audit(actor,"YOUTUBE_SYNC_RETRIED",id,"Failed synchronization requeued from its saved checkpoint.");}
    JsonNode request(UUID configuration,String resource,Map<String,String> params,ClaimedJob job){
        SavedKey saved=store.key(configuration);if(!saved.enabled())throw new YouTubeDataClient.Failure("API_CONFIGURATION_DISABLED","The channel's API configuration is disabled.",false,false);
        String key=cipher.decrypt(saved.encryptedKey());
        if(!store.reserveQuota(configuration))throw new YouTubeDataClient.Failure("LOCAL_QUOTA_EXHAUSTED","The configured daily quota budget is exhausted. The job will resume after the Pacific midnight reset.",true,true);
        if(job!=null)jobs.apiUnit(job);
        try{JsonNode response=client.get(resource,params,key);store.connectionStatus(configuration,"VALID",saved.encryptedKey());return response;}
        catch(YouTubeDataClient.Failure failure){
            if(!store.key(configuration).encryptedKey().equals(saved.encryptedKey()))throw new YouTubeDataClient.Failure("CREDENTIAL_CHANGED","The API credential changed during this request. The job will retry with the current key.",true,false);
            if(failure.quota()) store.connectionStatus(configuration,"QUOTA_EXHAUSTED",saved.encryptedKey());
            else if(failure.retryable()) store.connectionStatus(configuration,"TEMPORARY_FAILURE",saved.encryptedKey());
            else if("API_CONFIGURATION_REJECTED".equals(failure.code())) store.connectionStatus(configuration,"REJECTED",saved.encryptedKey());
            throw failure;
        }
    }
    private String categoryName(String id){return id.isBlank()?"":store.categoryOptions().stream().filter(c->c.id().equals(id)).findFirst().orElseThrow(()->bad("YOUTUBE_CATEGORY_INVALID","Choose an existing Watch category.")).name();}
    private void audit(UUID actor,String action,UUID entity,String message){audit.auditAdministratorAction(actor,action,"YOUTUBE",entity,message);}
    private static void validateKey(String key){if(key==null||!key.matches("[A-Za-z0-9_-]{20,200}"))throw bad("YOUTUBE_KEY_INVALID","Enter a valid Google API key.");}
    private static void validateQuota(int quota){if(quota<50||quota>1000000)throw bad("YOUTUBE_QUOTA_INVALID","Set a daily quota budget between 50 and 1000000 units.");}
    static ApiException apiFailure(YouTubeDataClient.Failure failure){return new ApiException(failure.retryable()?HttpStatus.SERVICE_UNAVAILABLE:HttpStatus.BAD_REQUEST,failure.code(),failure.getMessage());}
    static Instant due(Channel c,Settings s){Instant now=Instant.now();return List.of(c.lastNewSyncAt()==null?now:c.lastNewSyncAt().plus(Duration.ofMinutes(s.newVideoIntervalMinutes())),c.lastMetadataSyncAt()==null?now:c.lastMetadataSyncAt().plus(Duration.ofHours(s.metadataIntervalHours())),c.lastAvailabilitySyncAt()==null?now:c.lastAvailabilitySyncAt().plus(Duration.ofHours(s.availabilityIntervalHours()))).stream().min(Comparator.naturalOrder()).orElse(now);}
    static Map<String,String> resolveChannelInput(String input){
        String value=empty(input).strip();if(value.length()>500)throw bad("YOUTUBE_CHANNEL_INVALID","Enter a channel ID, @handle or YouTube channel URL.");
        if(value.startsWith("https://")||value.startsWith("http://")){
            try{URI uri=URI.create(value);if(!List.of("youtube.com","www.youtube.com","m.youtube.com").contains(uri.getHost())||uri.getUserInfo()!=null||uri.getPort()!=-1)throw new IllegalArgumentException();
                String[] parts=uri.getPath().split("/");if(parts.length==3&&"channel".equals(parts[1]))value=parts[2];else if(parts.length==3&&"user".equals(parts[1]))return Map.of("forUsername",URLDecoder.decode(parts[2],StandardCharsets.UTF_8));else if(parts.length==2&&parts[1].startsWith("@"))value=URLDecoder.decode(parts[1],StandardCharsets.UTF_8);else throw new IllegalArgumentException();
            }catch(Exception e){throw bad("YOUTUBE_CHANNEL_INVALID","Use the channel's /channel/ID or /@handle URL.");}
        }
        if(value.matches("UC[A-Za-z0-9_-]{22}"))return Map.of("id",value);
        if(value.startsWith("@")&&value.length()>1&&!value.chars().anyMatch(Character::isWhitespace))return Map.of("forHandle",value);
        throw bad("YOUTUBE_CHANNEL_INVALID","Enter a channel ID, @handle or YouTube channel URL.");
    }
}
