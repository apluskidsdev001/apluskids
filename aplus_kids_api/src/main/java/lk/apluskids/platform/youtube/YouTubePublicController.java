package lk.apluskids.platform.youtube;

import static lk.apluskids.platform.youtube.YouTubeModels.*;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/youtube")
public class YouTubePublicController {
    private final YouTubeStore store;
    private final YouTubeCatalogCache cache;

    public YouTubePublicController(YouTubeStore store) {
        this(store, null);
    }

    @Autowired
    public YouTubePublicController(YouTubeStore store, YouTubeCatalogCache cache) {
        this.store = store;
        this.cache = cache;
    }

    @GetMapping("/videos")
    public ResponseEntity<Page<Video>> videos(
        @RequestParam(defaultValue = "") String search,
        @RequestParam(defaultValue = "") String channel,
        @RequestParam(defaultValue = "") String category,
        @RequestParam(defaultValue = "") String playlist,
        @RequestParam(defaultValue = "") String type,
        @RequestParam(defaultValue = "false") boolean featured,
        @RequestParam(defaultValue = "latest") String sort,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size
    ) {
        Query q = new Query(search, channel, category, playlist, type, featured ? "featured" : "", sort, "", "", page, size);
        // Only cache non-free-text-search catalog queries so cache key cardinality stays bounded under attack
        if (cache != null && (search == null || search.isBlank())) {
            String key = "videos|" + channel + "|" + category + "|" + playlist + "|" + type + "|" + featured + "|" + sort + "|" + page + "|" + size;
            return cached(cache.getOrLoad(key, () -> store.videos(q, false)));
        }
        return cached(store.videos(q, false));
    }

    @GetMapping("/videos/{id}")
    public ResponseEntity<Video> video(@PathVariable String id) {
        if (cache != null) {
            return cached(cache.getOrLoad("video|" + id, () -> store.video(id, false)));
        }
        return cached(store.video(id, false));
    }

    @GetMapping("/shorts")
    public ResponseEntity<ShortsPage> shorts(
        @RequestParam(defaultValue = "") String cursor,
        @RequestParam(defaultValue = "latest") String sort,
        @RequestParam(defaultValue = "16") int size
    ) {
        if (cache != null) {
            String key = "shorts|" + cursor + "|" + sort + "|" + size;
            return cached(cache.getOrLoad(key, () -> store.shortsFeed(cursor, sort, size)));
        }
        return cached(store.shortsFeed(cursor, sort, size));
    }

    @GetMapping("/playlists/{id}")
    public ResponseEntity<PlaylistDetail> playlist(
        @PathVariable String id,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "30") int size
    ) {
        if (cache != null) {
            String key = "playlist|" + id + "|" + page + "|" + size;
            return cached(cache.getOrLoad(key, () -> store.playlistDetail(id, page, size)));
        }
        return cached(store.playlistDetail(id, page, size));
    }

    @GetMapping("/options")
    public ResponseEntity<?> options() {
        if (cache != null) {
            return cached(cache.getOrLoad("options", () -> Map.of(
                "categories", store.categoryOptions(),
                "channels", store.publicChannels().stream().map(c -> Map.of("id", c.id(), "name", c.name())).toList(),
                "playlists", store.playlists(false)
            )));
        }
        return cached(Map.of(
            "categories", store.categoryOptions(),
            "channels", store.publicChannels().stream().map(c -> Map.of("id", c.id(), "name", c.name())).toList(),
            "playlists", store.playlists(false)
        ));
    }

    private <T> ResponseEntity<T> cached(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(15, TimeUnit.SECONDS).cachePublic()).body(body);
    }
}
