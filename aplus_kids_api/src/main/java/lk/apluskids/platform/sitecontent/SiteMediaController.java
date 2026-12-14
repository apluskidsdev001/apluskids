package lk.apluskids.platform.sitecontent;

import java.io.IOException;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import lk.apluskids.platform.common.ImageUploadValidation;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.*;
import org.springframework.http.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class SiteMediaController {
    private final Path root;
    private static final Map<String, String> TYPES = Map.of("image/jpeg", "jpg", "image/png", "png", "image/webp", "webp", "image/gif", "gif", "video/mp4", "mp4", "video/webm", "webm");
    public SiteMediaController(@Value("${aplus.site-media.storage-path:${APLUS_SITE_MEDIA_STORAGE_PATH:./data/site-media}}") String directory) { root = Path.of(directory).toAbsolutePath().normalize(); }
    public record Uploaded(String url, String name, String contentType, long size) {}
    @PostMapping("/api/v1/admin/site-media")
    public Uploaded upload(JwtAuthenticationToken auth, @RequestParam("file") MultipartFile file) throws IOException {
        var roles = auth == null ? null : auth.getToken().getClaimAsStringList("roles");
        if (roles == null || roles.stream().noneMatch(r -> r.equals("ROLE_ADMIN") || r.equals("ROLE_SUPER_ADMIN"))) throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_REQUIRED", "Administrator access is required.");
        String type = Optional.ofNullable(file.getContentType()).orElse("").toLowerCase(Locale.ROOT);
        if (!TYPES.containsKey(type)) throw bad("Use JPG, PNG, WebP, GIF, MP4 or WebM files.");
        if (file.isEmpty() || file.getSize() > (type.startsWith("image/") ? 20L : 150L) * 1024 * 1024) throw bad("Images must be 20 MB or smaller; videos must be 150 MB or smaller.");
        if (type.startsWith("image/")) ImageUploadValidation.validate(file, type);
        else try (var stream = file.getInputStream()) {
            byte[] header = stream.readNBytes(16);
            boolean valid = type.equals("video/mp4") ? header.length >= 12 && new String(header, 4, 4, java.nio.charset.StandardCharsets.US_ASCII).equals("ftyp") : header.length >= 4 && (header[0] & 255) == 26 && (header[1] & 255) == 69 && (header[2] & 255) == 223 && (header[3] & 255) == 163;
            if (!valid) throw bad("The video contents do not match the selected file type.");
        }
        Files.createDirectories(root);
        String name = UUID.randomUUID() + "." + TYPES.get(type);
        Path target = root.resolve(name), temporary = Files.createTempFile(root, "upload-", ".tmp");
        try { file.transferTo(temporary); Files.move(temporary, target); } finally { Files.deleteIfExists(temporary); }
        String original = Optional.ofNullable(file.getOriginalFilename()).orElse(name).replace('\\', '_').replace('\r', '_').replace('\n', '_');
        return new Uploaded("/api/v1/site-media/" + name, original, type, file.getSize());
    }
    @GetMapping("/api/v1/site-media/{name}")
    public ResponseEntity<Resource> read(@PathVariable String name) {
        if (!name.matches("[a-f0-9-]{36}\\.(jpg|png|webp|gif|mp4|webm)")) return ResponseEntity.notFound().build();
        Path path = root.resolve(name).normalize();
        if (!path.startsWith(root) || !Files.isRegularFile(path)) return ResponseEntity.notFound().build();
        String extension = name.substring(name.lastIndexOf('.') + 1);
        String type = TYPES.entrySet().stream().filter(e -> e.getValue().equals(extension)).findFirst().orElseThrow().getKey();
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(type)).header("X-Content-Type-Options", "nosniff").cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable()).body(new FileSystemResource(path));
    }
    private static ApiException bad(String message) { return new ApiException(HttpStatus.BAD_REQUEST, "MEDIA_INVALID", message); }
}
