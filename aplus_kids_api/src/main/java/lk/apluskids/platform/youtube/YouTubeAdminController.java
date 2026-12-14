package lk.apluskids.platform.youtube;

import static lk.apluskids.platform.youtube.YouTubeModels.*;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin/youtube")
public class YouTubeAdminController {
    private final YouTubeIntegrationService service;private final YouTubeStore store;private final YouTubeJobs jobs;
    public YouTubeAdminController(YouTubeIntegrationService service,YouTubeStore store,YouTubeJobs jobs){this.service=service;this.store=store;this.jobs=jobs;}
    @GetMapping("/dashboard") public Dashboard dashboard(JwtAuthenticationToken auth){actor(auth,false);return service.dashboard();}
    @GetMapping("/permissions") public Object permissions(JwtAuthenticationToken auth){actor(auth,false);return Map.of("canManageCredentials",auth.getToken().getClaimAsStringList("roles").contains("ROLE_SUPER_ADMIN"));}
    @GetMapping("/options") public Object options(JwtAuthenticationToken auth){actor(auth,false);return Map.of("categories",store.categoryOptions(),"programmes",store.programmeOptions(),"playlists",store.playlists(true));}
    @PostMapping("/configurations/test") public Object test(JwtAuthenticationToken auth,@RequestBody KeyTest request){actor(auth,true);service.test(request.apiKey());return Map.of("valid",true,"message","YouTube accepted this API key. Testing uses approximately 1 quota unit.");}
    @PostMapping("/configurations") public Object createKey(JwtAuthenticationToken auth,@RequestBody KeyRequest request){return Map.of("id",service.saveKey(null,request,actor(auth,true)));}
    @PutMapping("/configurations/{id}/key") public Object replaceKey(JwtAuthenticationToken auth,@PathVariable UUID id,@RequestBody KeyRequest request){return Map.of("id",service.saveKey(id,request,actor(auth,true)));}
    @PatchMapping("/configurations/{id}") public void configuration(JwtAuthenticationToken auth,@PathVariable UUID id,@RequestBody ConfigurationUpdate request){service.configure(id,request,actor(auth,true));}
    @DeleteMapping("/configurations/{id}") public void deleteKey(JwtAuthenticationToken auth,@PathVariable UUID id){service.deleteKey(id,actor(auth,true));}
    @PostMapping("/channels") public Channel connect(JwtAuthenticationToken auth,@RequestBody ChannelRequest request){return service.connect(request,actor(auth,false));}
    @PatchMapping("/channels/{id}") public void channel(JwtAuthenticationToken auth,@PathVariable String id,@RequestBody ChannelUpdate request){service.updateChannel(id,request,actor(auth,false));}
    @PostMapping("/channels/{id}/sync") public Object sync(JwtAuthenticationToken auth,@PathVariable String id,@RequestBody SyncRequest request){return Map.of("id",service.sync(id,request.mode(),actor(auth,false)));}
    @PutMapping("/settings") public void settings(JwtAuthenticationToken auth,@RequestBody Settings request){service.settings(request,actor(auth,false));}
    @GetMapping("/videos") public Page<Video> videos(JwtAuthenticationToken auth,@RequestParam(defaultValue="") String search,@RequestParam(defaultValue="") String channel,@RequestParam(defaultValue="") String category,@RequestParam(defaultValue="") String playlist,@RequestParam(defaultValue="") String type,@RequestParam(defaultValue="") String status,@RequestParam(defaultValue="latest") String sort,@RequestParam(defaultValue="") String from,@RequestParam(defaultValue="") String to,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="24") int size){actor(auth,false);return store.videos(new Query(search,channel,category,playlist,type,status,sort,from,to,page,size),true);}
    @PatchMapping("/videos/{id}") public void video(JwtAuthenticationToken auth,@PathVariable String id,@RequestBody OverrideRequest request){service.override(id,request,actor(auth,false));}
    @PostMapping("/videos/bulk") public void bulk(JwtAuthenticationToken auth,@RequestBody BulkOverride request){service.bulk(request,actor(auth,false));}
    @PostMapping("/reclassify") public YouTubeAutoClassifier.ReclassifyResult reclassify(JwtAuthenticationToken auth){return service.reclassifyAll(actor(auth,false));}
    @PostMapping("/videos/{id}/refresh") public Object refresh(JwtAuthenticationToken auth,@PathVariable String id){return Map.of("id",service.refreshVideo(id,actor(auth,false)));}
    @GetMapping("/jobs") public Page<Job> jobs(JwtAuthenticationToken auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size){actor(auth,false);return jobs.jobs(page,size,false);}
    @PostMapping("/jobs/{id}/retry") public void retry(JwtAuthenticationToken auth,@PathVariable UUID id){service.retry(id,actor(auth,false));}
    @GetMapping("/logs") public Page<Log> logs(JwtAuthenticationToken auth,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="25") int size){actor(auth,false);return jobs.logs(page,size);}
    static UUID actor(JwtAuthenticationToken auth,boolean superOnly){
        if(auth==null||!auth.isAuthenticated())throw new ApiException(HttpStatus.UNAUTHORIZED,"AUTHENTICATION_REQUIRED","Sign in to continue.");
        List<String> roles=auth.getToken().getClaimAsStringList("roles");
        if(roles==null||(!roles.contains("ROLE_SUPER_ADMIN")&&(superOnly||!roles.contains("ROLE_ADMIN"))))throw new ApiException(HttpStatus.FORBIDDEN,"YOUTUBE_ADMIN_REQUIRED",superOnly?"Super Admin access is required to manage API credentials.":"Administrator access is required.");
        try{return UUID.fromString(auth.getToken().getSubject());}catch(IllegalArgumentException error){throw new ApiException(HttpStatus.UNAUTHORIZED,"AUTHENTICATION_REQUIRED","Sign in again to continue.");}
    }
}
