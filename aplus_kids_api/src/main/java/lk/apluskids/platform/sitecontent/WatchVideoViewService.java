package lk.apluskids.platform.sitecontent;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import lk.apluskids.platform.youtube.YouTubeStore;

@Service
class WatchVideoViewService {
    private static final String VIDEOS_KEY = "aplus-published-watch-videos";
    private static final ObjectMapper JSON = new ObjectMapper();
    private final PublishedSiteContentRepository published;
    private final WatchVideoViewRepository views;
    private final YouTubeStore catalogue;

    WatchVideoViewService(PublishedSiteContentRepository published, WatchVideoViewRepository views, YouTubeStore catalogue) {
        this.published = published;
        this.views = views;
        this.catalogue = catalogue;
    }

    @Transactional(readOnly = true)
    Map<String, Long> totals(String rawIds) {
        if (rawIds == null || rawIds.isBlank() || rawIds.length() > 1199) throw invalid();
        String[] values = rawIds.split(",", -1);
        if (values.length > 100) throw invalid();
        LinkedHashSet<String> unique = new LinkedHashSet<>();
        for (String id : values) { validateId(id); unique.add(id); }
        return views.totals(catalogue.trackableIds(List.copyOf(unique)));
    }

    @Transactional
    long recordStart(String id) {
        validateId(id);
        // Unknown children's status is deliberately ineligible. No tracking for Made for Kids videos.
        if (!catalogue.trackable(id)) throw notPublished();
        return views.increment(id);
    }

    static String youtubeId(String value) {
        try {
            URI url = URI.create(value.trim());
            String scheme = url.getScheme();
            if (!("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme)) || url.getRawUserInfo() != null
                || (url.getPort() != -1 && url.getPort() != 80 && url.getPort() != 443)) return "";
            String host = url.getHost() == null ? "" : url.getHost().toLowerCase(Locale.ROOT);
            List<String> parts = Arrays.stream(url.getPath().split("/")).filter(part -> !part.isEmpty()).toList();
            String id = "";
            if (Set.of("youtu.be", "www.youtu.be").contains(host) && parts.size() == 1) id = parts.getFirst();
            else if (Set.of("youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com").contains(host)) {
                if (("/watch".equals(url.getPath()) || "/".equals(url.getPath())) && !host.contains("nocookie") && url.getRawQuery() != null) {
                    for (String entry : url.getRawQuery().split("&")) {
                        String[] pair = entry.split("=", 2);
                        if (pair.length == 2 && "v".equals(URLDecoder.decode(pair[0], StandardCharsets.UTF_8))) {
                            id = URLDecoder.decode(pair[1], StandardCharsets.UTF_8);
                            break;
                        }
                    }
                } else if (parts.size() == 2 && Set.of("shorts", "embed", "live").contains(parts.getFirst())) id = parts.get(1);
            }
            return id.matches("[A-Za-z0-9_-]{11}") ? id : "";
        } catch (IllegalArgumentException exception) { return ""; }
    }

    private static void validateId(String id) { if (id == null || !id.matches("[A-Za-z0-9_-]{11}")) throw invalid(); }
    private static ApiException invalid() { return new ApiException(HttpStatus.BAD_REQUEST, "WATCH_VIDEO_ID_INVALID", "Choose valid YouTube video IDs (at most 100)."); }
    private static ApiException notPublished() { return new ApiException(HttpStatus.NOT_FOUND, "WATCH_VIDEO_NOT_PUBLISHED", "This video is not in the published Watch library."); }
}
