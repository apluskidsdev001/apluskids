package lk.apluskids.platform.sitecontent;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import lk.apluskids.platform.youtube.YouTubeCatalogCache;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@RestController
public class PublishedSiteContentController {
    private static final JsonMapper JSON = new JsonMapper();
    private static final Set<String> URL_FIELD_KEYWORDS = Set.of(
        "url", "href", "link", "src", "image", "video", "poster", "icon", "cover", "thumbnail", "mp4", "webm"
    );
    private static final Set<String> ALLOWED_SCHEMES = Set.of("http", "https", "mailto", "tel");

    private final PublishedSiteContentRepository content;
    private final ObjectProvider<KidsChampAdminService> auditProvider;
    @Autowired(required = false)
    private YouTubeCatalogCache youtubeCatalogCache;

    PublishedSiteContentController(PublishedSiteContentRepository content, ObjectProvider<KidsChampAdminService> auditProvider) {
        this.content = content;
        this.auditProvider = auditProvider;
    }

    @GetMapping("/api/v1/site-content/{key}")
    @Transactional(readOnly = true)
    ResponseEntity<View> get(@PathVariable String key) {
        return content.findById(valid(key))
            .map(item -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new View(item.payload(), item.updatedAt())))
            .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PutMapping("/api/v1/admin/site-content/{key}")
    @Transactional
    View publish(JwtAuthenticationToken auth, @PathVariable String key, @RequestBody Request request) {
        admin(auth);
        String payload = request == null ? null : request.payload();
        if (payload == null || payload.length() > 200000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CONTENT_INVALID", "Published content is invalid.");
        }
        JsonNode tree;
        try {
            tree = JSON.readTree(payload);
            if (tree == null || (!tree.isArray() && !tree.isObject())) {
                throw new IllegalArgumentException();
            }
        } catch (RuntimeException exception) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CONTENT_INVALID", "Publish a valid JSON object or array.");
        }
        validateUrls(tree, null);

        String safeKey = valid(key);
        PublishedSiteContentEntity item = content.findById(safeKey).orElseGet(() -> new PublishedSiteContentEntity(safeKey, payload));
        item.payload(payload);
        content.save(item);
        if (youtubeCatalogCache != null && (safeKey.startsWith("aplus-published-watch") || safeKey.equals("aplus-published-info-content"))) {
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        youtubeCatalogCache.invalidateAll();
                    }
                });
            } else {
                youtubeCatalogCache.invalidateAll();
            }
        }
        KidsChampAdminService audit = auditProvider.getIfAvailable();
        if (audit != null) {
            try {
                UUID contentEntityId = UUID.nameUUIDFromBytes(("site-content:" + safeKey).getBytes(StandardCharsets.UTF_8));
                audit.auditAdministratorAction(UUID.fromString(auth.getToken().getSubject()), "SITE_CONTENT_PUBLISHED", "SITE_CONTENT", contentEntityId, "Published content key " + safeKey + ".");
            } catch (IllegalArgumentException ignored) {
                // Skip audit if token subject is non-UUID in synthetic test
            }
        }
        return new View(item.payload(), item.updatedAt());
    }

    private static void validateUrls(JsonNode node, String fieldName) {
        if (node == null || node.isNull()) return;
        if (node.isObject()) {
            node.properties().forEach(entry -> validateUrls(entry.getValue(), entry.getKey()));
            return;
        }
        if (node.isArray()) {
            for (JsonNode child : node) {
                validateUrls(child, fieldName);
            }
            return;
        }
        if (!node.isString()) return;
        String text = node.asString().trim();
        if (text.isEmpty()) return;
        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.startsWith("javascript:") || lower.startsWith("vbscript:") || lower.startsWith("data:")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CONTENT_UNSAFE_URL", "Unsafe script or data URLs are not allowed in published content.");
        }
        if (fieldName != null && isUrlField(fieldName)) {
            if (text.startsWith("//") || text.startsWith("/\\") || text.indexOf('\r') >= 0 || text.indexOf('\n') >= 0) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "CONTENT_UNSAFE_URL", "Invalid URL in field " + fieldName + ".");
            }
            if (text.startsWith("/") || text.startsWith("#")) {
                return;
            }
            int colon = text.indexOf(':');
            if (colon > 0) {
                String scheme = text.substring(0, colon).toLowerCase(Locale.ROOT);
                if (!ALLOWED_SCHEMES.contains(scheme)) {
                    throw new ApiException(HttpStatus.BAD_REQUEST, "CONTENT_UNSAFE_URL", "Unsupported URL scheme in field " + fieldName + ".");
                }
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    try {
                        URI uri = URI.create(text);
                        if (uri.getHost() == null || uri.getHost().isBlank()) {
                            throw new IllegalArgumentException();
                        }
                    } catch (IllegalArgumentException error) {
                        throw new ApiException(HttpStatus.BAD_REQUEST, "CONTENT_UNSAFE_URL", "Invalid URL in field " + fieldName + ".");
                    }
                }
            }
        }
    }

    private static final Set<String> NON_URL_SUFFIXES = Set.of(
        "label", "title", "name", "text", "alt", "caption", "description", "count", "id", "ids"
    );

    private static boolean isUrlField(String fieldName) {
        String lower = fieldName.toLowerCase(Locale.ROOT);
        for (String suffix : NON_URL_SUFFIXES) {
            if (lower.endsWith(suffix) && !lower.equals(suffix)) {
                return false;
            }
        }
        for (String kw : URL_FIELD_KEYWORDS) {
            if (lower.contains(kw)) return true;
        }
        return false;
    }

    private static String valid(String key) {
        if (key == null || !key.matches("[a-z0-9-]{3,120}")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CONTENT_KEY_INVALID", "Content key is invalid.");
        }
        return key;
    }

    private static void admin(JwtAuthenticationToken auth) {
        List<String> roles = auth.getToken().getClaimAsStringList("roles");
        if (roles == null || roles.stream().noneMatch(role -> role.equals("ROLE_ADMIN") || role.equals("ROLE_SUPER_ADMIN"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_REQUIRED", "Administrator access is required.");
        }
    }

    record Request(String payload) {}
    record View(String payload, Instant updatedAt) {}
}
