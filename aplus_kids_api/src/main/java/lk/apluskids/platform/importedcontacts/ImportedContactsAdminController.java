package lk.apluskids.platform.importedcontacts;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.*;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;

/** Paginated access to imported, unverified children; separate from login identities. */
@RestController
@RequestMapping("/api/v1/admin/imported-contacts")
public class ImportedContactsAdminController {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json = new ObjectMapper();
    public ImportedContactsAdminController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @GetMapping("/summary")
    public Map<String,Object> summary(JwtAuthenticationToken auth) {
        admin(auth);
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("records", jdbc.queryForObject("SELECT count(*) FROM imported_child_records WHERE issues <> '[\"ERASED\"]'::jsonb", Long.class));
        result.put("contacts", jdbc.queryForObject("SELECT count(*) FROM imported_contacts", Long.class));
        result.put("sourceRows", jdbc.queryForObject("SELECT coalesce(sum(contact_row_count),0) FROM legacy_contact_imports", Long.class));
        result.put("duplicateRows", jdbc.queryForObject("SELECT coalesce(sum(duplicate_row_count),0) FROM legacy_contact_imports", Long.class));
        result.put("unknownBirthYears", jdbc.queryForObject("SELECT count(*) FROM imported_child_records WHERE birth_date IS NULL AND issues <> '[\"ERASED\"]'::jsonb", Long.class));
        result.put("needsReview", jdbc.queryForObject("SELECT count(*) FROM imported_child_records WHERE issues <> '[]'::jsonb AND issues <> '[\"ERASED\"]'::jsonb", Long.class));
        result.put("sheets", jdbc.queryForList("SELECT DISTINCT sheet_name FROM legacy_contact_import_rows WHERE row_kind='CONTACT' ORDER BY sheet_name", String.class));
        result.put("imports", jdbc.queryForList("SELECT source_filename, sheet_count, source_row_count, contact_row_count, unique_record_count, duplicate_row_count, imported_at FROM legacy_contact_imports ORDER BY imported_at DESC"));
        return result;
    }

    @GetMapping
    public Map<String,Object> records(JwtAuthenticationToken auth,
            @RequestParam(defaultValue="") String search,
            @RequestParam(defaultValue="") String sheet,
            @RequestParam(defaultValue="0") int month,
            @RequestParam(defaultValue="false") boolean needsReview,
            @RequestParam(defaultValue="0") int page,
            @RequestParam(defaultValue="50") int size) {
        admin(auth);
        if (page < 0 || page > 1_000_000 || size < 1 || size > 100 || month < 0 || month > 12 || search.length() > 150 || sheet.length() > 150)
            throw new ApiException(HttpStatus.BAD_REQUEST,"IMPORT_FILTER_INVALID","Choose a valid page and filter.");
        List<Object> values = new ArrayList<>();
        StringBuilder where = new StringBuilder(" WHERE r.issues <> '[\"ERASED\"]'::jsonb");
        if (!search.isBlank()) {
            String needle = "%" + search.trim().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
            where.append(" AND (lower(r.full_name) LIKE ? ESCAPE '!' OR lower(r.raw_phone) LIKE ? ESCAPE '!' OR lower(r.district) LIKE ? ESCAPE '!' OR c.phone_e164 LIKE ? ESCAPE '!')");
            Collections.addAll(values, needle, needle, needle, needle);
        }
        if (!sheet.isBlank()) {
            where.append(" AND EXISTS (SELECT 1 FROM legacy_contact_import_rows s WHERE s.record_id=r.id AND s.sheet_name=?)"); values.add(sheet);
        }
        if (month > 0) { where.append(" AND r.birth_month=?"); values.add(month); }
        if (needsReview) where.append(" AND r.issues <> '[]'::jsonb");
        String from = " FROM imported_child_records r LEFT JOIN imported_contacts c ON c.id=r.contact_id";
        long total = Objects.requireNonNull(jdbc.queryForObject("SELECT count(*)" + from + where, Long.class, values.toArray()));
        values.add(size); values.add((long) page * size);
        List<Map<String,Object>> records = jdbc.query("SELECT r.public_id,r.full_name,r.birth_date,r.birth_month,r.birth_day,r.recorded_age,r.address,r.district,r.raw_phone,c.phone_e164,r.issues," +
            "(SELECT count(*) FROM legacy_contact_import_rows s WHERE s.record_id=r.id) AS source_count," +
            "(SELECT string_agg(source.sheet_name, ', ' ORDER BY source.sheet_name) FROM (SELECT DISTINCT s.sheet_name FROM legacy_contact_import_rows s WHERE s.record_id=r.id) source) AS sheets" +
            from + where + " ORDER BY r.id LIMIT ? OFFSET ?", (row, index) -> record(row), values.toArray());
        return Map.of("records", records, "total", total, "page", page, "size", size);
    }

    private Map<String,Object> record(ResultSet row) throws SQLException {
        Map<String,Object> result = new LinkedHashMap<>();
        for (String field : List.of("public_id","full_name","birth_month","birth_day","recorded_age","address","district","raw_phone","phone_e164","source_count","sheets")) result.put(field, row.getObject(field));
        result.put("birth_date", row.getDate("birth_date") == null ? null : row.getDate("birth_date").toLocalDate().toString());
        try { result.put("issues", json.readValue(row.getString("issues"), new TypeReference<List<String>>() {})); }
        catch (Exception invalid) { throw new SQLException("Imported record issue metadata is invalid."); }
        return result;
    }

    private void admin(JwtAuthenticationToken auth) {
        List<String> roles = auth == null ? null : auth.getToken().getClaimAsStringList("roles");
        if (roles == null || roles.stream().noneMatch(role -> "ROLE_ADMIN".equals(role) || "ROLE_SUPER_ADMIN".equals(role)))
            throw new ApiException(HttpStatus.FORBIDDEN,"ADMIN_REQUIRED","Administrator access is required.");
    }
}
