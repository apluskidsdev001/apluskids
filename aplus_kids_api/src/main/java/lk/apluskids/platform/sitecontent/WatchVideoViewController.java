package lk.apluskids.platform.sitecontent;

import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class WatchVideoViewController {
    private final WatchVideoViewService views;
    WatchVideoViewController(WatchVideoViewService views) { this.views = views; }

    @GetMapping("/api/v1/watch/views")
    ResponseEntity<Totals> totals(@RequestParam("ids") String ids) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Totals(views.totals(ids)));
    }

    @PostMapping("/api/v1/watch/views/{videoId}")
    ResponseEntity<Total> recordStart(@PathVariable("videoId") String videoId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Total(videoId, views.recordStart(videoId)));
    }

    record Totals(Map<String, Long> counts) { }
    record Total(String videoId, long views) { }
}
