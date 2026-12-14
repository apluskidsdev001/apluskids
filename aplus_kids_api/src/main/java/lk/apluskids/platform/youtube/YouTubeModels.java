package lk.apluskids.platform.youtube;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class YouTubeModels {
    private YouTubeModels() { }
    public record Configuration(UUID id, String label, String maskedKey, boolean enabled, int dailyQuotaLimit, String connectionStatus, Instant testedAt) { }
    record SavedKey(UUID id, String encryptedKey, boolean enabled, int dailyQuotaLimit) { }
    public record Channel(String id, String name, String handle, String thumbnailUrl, String uploadsPlaylistId, UUID apiConfigurationId,
        boolean enabled, boolean publicVisible, boolean autoPublish, String defaultCategoryId, String defaultCategoryName,
        boolean initialImportComplete, Instant lastNewSyncAt, Instant lastMetadataSyncAt, Instant lastAvailabilitySyncAt) { }
    public record Settings(boolean enabled, int newVideoIntervalMinutes, int metadataIntervalHours, int availabilityIntervalHours) { }
    public record Category(String id, String name) { }
    public record Thumbnail(String url, int width, int height) { }
    public record Video(String id, String title, String description, String videoUrl, String thumbnailUrl, Map<String, Thumbnail> thumbnails,
        String channelId, String channelName, String channelThumbnailUrl, Instant publishedAt, long durationSeconds, Long youtubeViews,
        Long siteViews, List<String> tags, boolean embeddable, Boolean madeForKids, Boolean captionsAvailable, String availability,
        String type, String programmeId, String programmeName, boolean featured, int featuredOrder, boolean published, boolean hidden,
        List<Category> categories, Instant metadataCheckedAt, String customTitle, String customDescription, long siteLikes, long siteComments) {
        public Video(String id, String title, String description, String videoUrl, String thumbnailUrl, Map<String, Thumbnail> thumbnails,
            String channelId, String channelName, String channelThumbnailUrl, Instant publishedAt, long durationSeconds, Long youtubeViews,
            Long siteViews, List<String> tags, boolean embeddable, Boolean madeForKids, Boolean captionsAvailable, String availability,
            String type, String programmeId, String programmeName, boolean featured, int featuredOrder, boolean published, boolean hidden,
            List<Category> categories, Instant metadataCheckedAt, String customTitle, String customDescription) {
            this(id, title, description, videoUrl, thumbnailUrl, thumbnails, channelId, channelName, channelThumbnailUrl, publishedAt,
                durationSeconds, youtubeViews, siteViews, tags, embeddable, madeForKids, captionsAvailable, availability, type,
                programmeId, programmeName, featured, featuredOrder, published, hidden, categories, metadataCheckedAt, customTitle, customDescription, 0L, 0L);
        }
    }
    public record Playlist(String id, String channelId, String title, String description, String thumbnailUrl, long videoCount) { }
    public record PlaylistDetail(Playlist playlist, List<Video> items, long total, int page, int size, long totalPages) { }
    public record ShortsPage(List<Video> items, String nextCursor, boolean hasMore, long total) { }
    public record Page<T>(List<T> items, long total, int page, int size, long totalPages, boolean catalogConfigured,
        List<T> suggestions, String suggestionReason) {
        public Page(List<T> items, long total, int page, int size, long totalPages, boolean catalogConfigured) {
            this(items, total, page, size, totalPages, catalogConfigured, List.of(), "");
        }
    }
    public record Job(UUID id, String channelId, String channelName, String mode, String status, String phase,
        int importedCount, int updatedCount, int unavailableCount, int apiUnits, int attempts, String errorMessage,
        Instant createdAt, Instant startedAt, Instant finishedAt, Instant nextAttemptAt, long durationMs) { }
    public record Log(long id, UUID jobId, String channelId, String status, int importedCount, int updatedCount, int unavailableCount,
        int apiUnits, long durationMs, String message, Instant createdAt) { }
    public record Dashboard(boolean encryptionConfigured, boolean backgroundWorkEnabled, List<Configuration> configurations, List<Channel> channels, Settings settings,
        long importedVideos, long publishedVideos, long hiddenVideos, long importedToday, long failedJobs, long quotaUnitsToday,
        Instant lastSuccessfulSync, Instant nextScheduledSync, List<Job> activeJobs) { }
    public record KeyRequest(String label, @com.fasterxml.jackson.annotation.JsonProperty(access=com.fasterxml.jackson.annotation.JsonProperty.Access.WRITE_ONLY) String apiKey, Boolean enabled, Integer dailyQuotaLimit) { @Override public String toString(){return "KeyRequest[redacted]";} }
    public record KeyTest(@com.fasterxml.jackson.annotation.JsonProperty(access=com.fasterxml.jackson.annotation.JsonProperty.Access.WRITE_ONLY) String apiKey) { @Override public String toString(){return "KeyTest[redacted]";} }
    public record ChannelRequest(String input, UUID apiConfigurationId, Boolean enabled, Boolean publicVisible, Boolean autoPublish, String defaultCategoryId) { }
    public record ChannelUpdate(UUID apiConfigurationId, boolean enabled, boolean publicVisible, boolean autoPublish, String defaultCategoryId) { }
    public record ConfigurationUpdate(boolean enabled, int dailyQuotaLimit) { }
    public record OverrideRequest(Boolean published, Boolean hidden, Boolean featured, Integer featuredOrder, String programmeId,
        String programmeName, String customTitle, String customDescription, String type, List<String> categoryIds) { }
    public record BulkOverride(List<String> videoIds, OverrideRequest changes) { }
    public record SyncRequest(String mode) { }
    public record Query(String search, String channel, String category, String playlist, String type, String status, String sort,
        String from, String to, int page, int size) { }
    record ClaimedJob(UUID id, String channelId, String mode, String videoId, String cursor, int attempts, Instant createdAt, UUID workerId) { }
    record Batch(int imported, int updated, int unavailable) { }
}
