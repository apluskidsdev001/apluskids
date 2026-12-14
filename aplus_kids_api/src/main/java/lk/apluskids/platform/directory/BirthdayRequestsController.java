package lk.apluskids.platform.directory;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.MonthDay;
import java.util.*;
import javax.imageio.ImageIO;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import static lk.apluskids.platform.directory.DirectorySupport.*;

@RestController
public class BirthdayRequestsController {
    private static final long MAX_SINGLE_BYTES = 10L * 1024 * 1024;
    private static final long MAX_COMBINED_BYTES = 35L * 1024 * 1024;

    final DirectorySupport db;
    public BirthdayRequestsController(DirectorySupport db) { this.db = db; }
    record Upload(String name, String type, String kind, byte[] bytes) {}

    @PostMapping(path = "/api/v1/birthday/requests", consumes = "multipart/form-data")
    @Transactional
    public Object submit(
        JwtAuthenticationToken auth,
        @RequestParam Map<String, String> body,
        @RequestPart("photos") List<MultipartFile> photos,
        @RequestPart("slip") MultipartFile slip
    ) throws Exception {
        UUID key = uuid(body.get("requestKey"));
        String name = required(body, "fullName", 120);
        String phone = phone(required(body, "phoneOne", 24));
        String second = text(body, "phoneTwo");
        if (!second.isEmpty()) second = phone(second);
        int month = integer(body, "birthMonth", 0, 1, 12);
        int day = integer(body, "birthDay", 0, 1, 31);
        try { MonthDay.of(month, day); } catch (Exception e) { throw invalid("Choose a valid birthday day and month."); }
        LocalDate requestedFor;
        try { requestedFor = LocalDate.parse(required(body, "requestedFor", 10)); } catch (Exception e) { throw invalid("Choose a valid birthday booking date."); }
        LocalDate today = LocalDate.now(ZONE);
        boolean matchesBirthday = (requestedFor.getMonthValue() == month && requestedFor.getDayOfMonth() == day)
            || (month == 2 && day == 29 && !requestedFor.isLeapYear()
                && ((requestedFor.getMonthValue() == 2 && requestedFor.getDayOfMonth() == 28)
                    || (requestedFor.getMonthValue() == 3 && requestedFor.getDayOfMonth() == 1)));
        if (requestedFor.isBefore(today) || requestedFor.isAfter(today.plusDays(120)) || !matchesBirthday) {
            throw invalid("Choose a birthday booking date within the next 120 days.");
        }
        String city = required(body, "city", 120), age = text(body, "age"), message = text(body, "message");
        if (age.length() > 40 || message.length() > 4000) throw invalid("The age or message is too long.");
        if (!text(body, "consent").equals("true")) throw invalid("Confirm that you are authorized to submit these birthday details and photos.");
        if (!text(body, "paymentMode").equals("slip")) throw invalid("Online payment is not available yet. Choose the payment-slip option.");
        if (photos == null || photos.isEmpty() || photos.size() > 6) throw invalid("Upload between 1 and 6 photos.");

        long declaredTotal = slip == null ? 0L : Math.max(0L, slip.getSize());
        for (var photo : photos) {
            if (photo == null || photo.isEmpty() || photo.getSize() > MAX_SINGLE_BYTES) {
                throw invalid("Each photo or payment slip must be a JPEG or PNG image under 10 MB.");
            }
            declaredTotal += photo.getSize();
        }
        if (slip == null || slip.isEmpty() || slip.getSize() > MAX_SINGLE_BYTES) {
            throw invalid("Each photo or payment slip must be a JPEG or PNG image under 10 MB.");
        }
        if (declaredTotal > MAX_COMBINED_BYTES) {
            throw invalid("The combined image upload must be under 35 MB.");
        }

        List<Upload> uploads = new ArrayList<>();
        for (var photo : photos) uploads.add(read(photo, "PHOTO"));
        uploads.add(read(slip, "SLIP"));
        if (uploads.stream().mapToLong(u -> u.bytes().length).sum() > MAX_COMBINED_BYTES) {
            throw invalid("The combined image upload must be under 35 MB.");
        }

        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        digest.update(json(new TreeMap<>(body)).getBytes(StandardCharsets.UTF_8));
        for (var upload : uploads) digest.update(upload.bytes());
        String hash = HexFormat.of().formatHex(digest.digest());

        // Serializes retries of the same anonymous receipt key without exposing personal data.
        db.jdbc.execute((org.springframework.jdbc.core.ConnectionCallback<Void>) connection -> {
            try (var statement = connection.prepareStatement("SELECT pg_advisory_xact_lock(?)")) {
                statement.setLong(1, key.getLeastSignificantBits());
                statement.execute();
            }
            return null;
        });
        var existing = db.rows("SELECT id,payload_sha256 FROM birthday_requests WHERE request_key=?", key);
        if (!existing.isEmpty()) {
            if (!existing.getFirst().get("payload_sha256").equals(hash)) {
                throw conflict("This receipt key belongs to a different request. Reset the form before sending changed details.");
            }
            return Map.of("id", existing.getFirst().get("id"), "status", "RECEIVED");
        }
        UUID owner = auth == null ? null : uuid(auth.getToken().getSubject());
        UUID id = UUID.randomUUID();
        db.jdbc.update(
            "INSERT INTO birthday_requests(id,request_key,user_id,child_name,birthday_month,birthday_day,recorded_age,hometown,phone_one,phone_two,message,payment_mode,payload_sha256) VALUES(?,?,(SELECT id FROM users WHERE public_id=?),?,?,?,?,?,?,?,?,'slip',?)",
            id, key, owner, name, month, day, age, city, phone, second, message, hash
        );
        db.jdbc.update("UPDATE birthday_requests SET requested_for=?::date WHERE id=?", requestedFor.toString(), id);
        if (!second.isEmpty()) db.jdbc.update("INSERT INTO directory_methods(person_id,kind,value,original) VALUES(?,'PHONE',?,?) ON CONFLICT DO NOTHING", id, second, second);
        for (var upload : uploads) db.jdbc.update("INSERT INTO birthday_request_media(request_id,kind,original_name,media_type,content) VALUES(?,?,?,?,?)", id, upload.kind(), upload.name(), upload.type(), upload.bytes());
        return Map.of("id", id, "status", "RECEIVED");
    }

    String phone(String value) {
        String result = db.jdbc.queryForObject("SELECT directory_normal_phone(?)", String.class, value);
        if (result == null) throw invalid("Enter a valid contact number.");
        return result;
    }

    Upload read(MultipartFile file, String kind) throws Exception {
        if (file == null || file.isEmpty() || file.getSize() > MAX_SINGLE_BYTES) {
            throw invalid("Each photo or payment slip must be a JPEG or PNG image under 10 MB.");
        }
        byte[] bytes = file.getBytes();
        String type;
        String format;
        if (bytes.length >= 8 && (bytes[0] & 255) == 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G') {
            type = "image/png";
            format = "png";
        } else if (bytes.length >= 3 && (bytes[0] & 255) == 0xff && (bytes[1] & 255) == 0xd8 && (bytes[2] & 255) == 0xff) {
            type = "image/jpeg";
            format = "jpg";
        } else {
            throw invalid("Use JPEG or PNG images for photos and payment slips.");
        }
        BufferedImage decoded;
        byte[] cleanBytes;
        try {
            try (var image = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
                var readers = ImageIO.getImageReaders(image);
                if (!readers.hasNext()) throw invalid("An uploaded image cannot be read.");
                var reader = readers.next();
                try {
                    reader.setInput(image);
                    int width = reader.getWidth(0);
                    int height = reader.getHeight(0);
                    if (width <= 0 || height <= 0 || (long) width * height > 40_000_000L) {
                        throw invalid("An image is too large. Use images smaller than 40 megapixels.");
                    }
                    decoded = reader.read(0);
                } finally {
                    reader.dispose();
                }
            }
            if (decoded == null) throw invalid("An uploaded image cannot be read.");
            // Re-encode into a fresh canvas to strip EXIF/GPS and non-pixel metadata from children's photos.
            BufferedImage clean = new BufferedImage(
                decoded.getWidth(),
                decoded.getHeight(),
                "png".equals(format) ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB
            );
            Graphics2D graphics = clean.createGraphics();
            try {
                if (!"png".equals(format)) {
                    graphics.setColor(Color.WHITE);
                    graphics.fillRect(0, 0, clean.getWidth(), clean.getHeight());
                }
                graphics.drawImage(decoded, 0, 0, null);
            } finally {
                graphics.dispose();
            }
            ByteArrayOutputStream stripped = new ByteArrayOutputStream();
            if (!ImageIO.write(clean, format, stripped) || stripped.size() == 0) {
                throw invalid("An uploaded image cannot be processed.");
            }
            cleanBytes = stripped.toByteArray();
        } catch (ApiException ex) {
            throw ex;
        } catch (IOException | RuntimeException ex) {
            throw invalid("An uploaded image is invalid or corrupted. Use a standard JPEG or PNG image.");
        }
        if (cleanBytes.length > MAX_SINGLE_BYTES) {
            throw invalid("Each photo or payment slip must be a JPEG or PNG image under 10 MB.");
        }
        String filename = Objects.toString(file.getOriginalFilename(), "image").replaceAll("[\\p{Cntrl}\\\\/]", "_");
        if (filename.length() > 255) filename = filename.substring(filename.length() - 255);
        return new Upload(filename, type, kind, cleanBytes);
    }

    @GetMapping("/api/v1/admin/birthday/requests/{id}")
    public Object detail(JwtAuthenticationToken auth, @PathVariable UUID id) {
        db.actor(auth);
        var result = new LinkedHashMap<>(db.one("SELECT id,child_name,birthday_month,birthday_day,requested_for,recorded_age,hometown,phone_one,phone_two,message,payment_mode,status,submitted_at,consent_accepted_at FROM birthday_requests WHERE id=?", id));
        result.put("media", db.rows("SELECT id,kind,original_name,media_type FROM birthday_request_media WHERE request_id=? ORDER BY kind,id", id));
        return result;
    }

    @GetMapping("/api/v1/admin/birthday/media/{id}")
    public ResponseEntity<byte[]> media(JwtAuthenticationToken auth, @PathVariable UUID id) {
        db.actor(auth);
        record MediaRow(String originalName, String mediaType, byte[] content) {}
        var rows = db.jdbc.query(
            "SELECT original_name,media_type,content FROM birthday_request_media WHERE id=?",
            (rs, rowNum) -> new MediaRow(rs.getString("original_name"), rs.getString("media_type"), rs.getBytes("content")),
            id
        );
        if (rows.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "BIRTHDAY_MEDIA_NOT_FOUND", "Birthday media was not found.");
        }
        var row = rows.getFirst();
        String originalName = row.originalName() == null ? "media" : row.originalName();
        String mediaType = row.mediaType() == null ? MediaType.APPLICATION_OCTET_STREAM_VALUE : row.mediaType();
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(originalName, StandardCharsets.UTF_8).build().toString())
            .header("X-Content-Type-Options", "nosniff")
            .cacheControl(CacheControl.noStore())
            .contentType(MediaType.parseMediaType(mediaType))
            .body(row.content());
    }
}
