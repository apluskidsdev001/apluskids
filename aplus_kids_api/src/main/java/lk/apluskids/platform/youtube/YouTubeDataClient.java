package lk.apluskids.platform.youtube;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Fixed Google origin; credentials travel in a header and never enter a URL or log. */
@Component
public class YouTubeDataClient {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final HttpClient http;
    public YouTubeDataClient() { this(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).followRedirects(HttpClient.Redirect.NEVER).build()); }
    YouTubeDataClient(HttpClient http) { this.http = http; }

    public JsonNode get(String resource, Map<String, String> parameters, String apiKey) {
        if (!Set.of("channels", "videos", "playlistItems", "playlists", "videoCategories").contains(resource)) throw new IllegalArgumentException("Unsupported YouTube resource");
        String query = parameters.entrySet().stream().filter(entry -> entry.getValue() != null && !entry.getValue().isBlank())
            .map(entry -> encode(entry.getKey()) + "=" + encode(entry.getValue())).collect(Collectors.joining("&"));
        HttpRequest request = HttpRequest.newBuilder(URI.create("https://www.googleapis.com/youtube/v3/" + resource + "?" + query))
            .header("X-Goog-Api-Key", apiKey).header("Accept", "application/json").timeout(Duration.ofSeconds(12)).GET().build();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.body().length() > 8_000_000) throw new Failure("RESPONSE_TOO_LARGE", "YouTube returned an unexpectedly large response.", true, false);
            JsonNode body = JSON.readTree(response.body());
            if (response.statusCode() == 200 && body != null && body.isObject() && (!body.has("items") || body.path("items").isArray())) return body;
            String reason = body == null ? "" : body.path("error").path("errors").path(0).path("reason").asText("");
            if (Set.of("quotaExceeded", "dailyLimitExceeded").contains(reason)) throw new Failure("QUOTA_EXHAUSTED", "YouTube's daily API quota is exhausted. Synchronization will resume after the quota resets.", true, true);
            if (Set.of("rateLimitExceeded", "userRateLimitExceeded").contains(reason)) throw new Failure("YOUTUBE_RATE_LIMIT", "YouTube requested a slower request rate. The job will retry automatically.", true, false);
            if (Set.of("keyInvalid", "accessNotConfigured", "ipRefererBlocked", "forbidden").contains(reason) || response.statusCode() == 401 || response.statusCode() == 403)
                throw new Failure("API_CONFIGURATION_REJECTED", "YouTube rejected this API configuration. Check API enablement and key restrictions.", false, false);
            if (response.statusCode() == 404 || Set.of("playlistNotFound", "channelNotFound", "videoNotFound").contains(reason))
                throw new Failure("YOUTUBE_RESOURCE_NOT_FOUND", "The requested public YouTube resource was not found.", false, false);
            if (response.statusCode() == 429 || response.statusCode() >= 500) throw new Failure("YOUTUBE_TEMPORARY_FAILURE", "YouTube is temporarily unavailable. The job will retry automatically.", true, false);
            throw new Failure("YOUTUBE_REQUEST_REJECTED", "YouTube could not return the requested public resource.", false, false);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new Failure("YOUTUBE_INTERRUPTED", "The synchronization was interrupted and can resume safely.", true, false);
        } catch (IOException error) {
            throw new Failure("YOUTUBE_UNREACHABLE", "YouTube could not be reached. The job will retry automatically.", true, false);
        }
    }
    public void testKey(String key) { get("videoCategories", Map.of("part", "id", "regionCode", "LK"), key); }
    private static String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }
    public static final class Failure extends RuntimeException {
        private final String code; private final boolean retryable; private final boolean quota;
        Failure(String code, String message, boolean retryable, boolean quota) { super(message); this.code = code; this.retryable = retryable; this.quota = quota; }
        public String code() { return code; } public boolean retryable() { return retryable; } public boolean quota() { return quota; }
    }
}
