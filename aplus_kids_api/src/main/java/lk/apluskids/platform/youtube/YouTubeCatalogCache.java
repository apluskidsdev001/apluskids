package lk.apluskids.platform.youtube;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;

/**
 * Bounded short-TTL LRU response cache for high-traffic public Watch catalog reads
 * (video lists, shorts feed, playlists, options). Prevents DB overload under visitor spikes
 * and invalidates immediately when admins modify or sync catalog metadata.
 */
@Component
public class YouTubeCatalogCache {
    private static final int MAX_ENTRIES = 512;
    private static final long TTL_NANOS = 15_000_000_000L;

    private record Entry(Object value, long expiresAtNanos) {}

    private final Map<String, Entry> entries = new LinkedHashMap<>(256, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Entry> eldest) {
            return size() > MAX_ENTRIES;
        }
    };

    @SuppressWarnings("unchecked")
    public <T> T getOrLoad(String key, Supplier<T> loader) {
        long now = System.nanoTime();
        synchronized (entries) {
            Entry cached = entries.get(key);
            if (cached != null && cached.expiresAtNanos() > now) {
                return (T) cached.value();
            }
            if (cached != null) {
                entries.remove(key);
            }
        }
        T loaded = loader.get();
        if (loaded != null) {
            synchronized (entries) {
                entries.put(key, new Entry(loaded, System.nanoTime() + TTL_NANOS));
            }
        }
        return loaded;
    }

    public void invalidateAll() {
        synchronized (entries) {
            entries.clear();
        }
    }
}
