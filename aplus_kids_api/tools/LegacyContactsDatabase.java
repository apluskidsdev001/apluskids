/* Operator-only database importer. Runs without starting the website, workers or mail.
 * Use the API runtime dependency classpath; see docs/LEGACY_CONTACT_IMPORT.md.
 */
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.flywaydb.core.Flyway;
import org.postgresql.PGConnection;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;
import java.io.*;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.sql.*;
import java.time.Instant;
import java.util.*;
import java.util.regex.*;

public class LegacyContactsDatabase {
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final List<String> EXISTING_TABLES = List.of("users", "child_profiles", "kids_champ_guest_contacts", "kids_champ_guest_participants", "kids_champ_submissions");
    record Database(String url, String user, String password) {
        Connection connect() throws SQLException { return DriverManager.getConnection(url, user, password); }
        URI uri() { return URI.create(url.substring(5)); }
        String name() { return uri().getPath().substring(1); }
        Database withName(String name) {
            URI value = uri();
            return new Database("jdbc:postgresql://" + value.getRawAuthority() + "/" + name + (value.getRawQuery() == null ? "" : "?" + value.getRawQuery()), user, password);
        }
        Map<String,String> pgEnvironment() {
            Map<String,String> env = new HashMap<>();
            env.put("PGHOST", uri().getHost());
            env.put("PGPORT", Integer.toString(uri().getPort() < 0 ? 5432 : uri().getPort()));
            env.put("PGDATABASE", name()); env.put("PGUSER", user); env.put("PGPASSWORD", password);
            env.put("PGCONNECT_TIMEOUT", "10"); env.put("PGCLIENTENCODING", "UTF8");
            return env;
        }
    }

    public static void main(String[] args) throws Exception {
        if (args.length == 0) throw new IllegalArgumentException("Choose inspect or apply.");
        Map<String,String> options = new HashMap<>();
        for (int i = 1; i < args.length; i += 2) {
            if (i + 1 == args.length || !args[i].startsWith("--")) throw new IllegalArgumentException("Options require values.");
            options.put(args[i].substring(2), args[i+1]);
        }
        Database database = readDatabase(options.get("config"));
        if ("inspect".equals(args[0])) {
            try (Connection connection = database.connect()) {
                connection.setReadOnly(true);
                Map<String,Object> result = new LinkedHashMap<>();
                result.put("database", database.name()); result.put("existingRecords", existingCounts(connection));
                result.put("latestMigration", scalarText(connection, "SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1"));
                result.put("serverVersion", scalarText(connection, "SHOW server_version"));
                System.out.println(JSON.writerWithDefaultPrettyPrinter().writeValueAsString(result));
            }
            return;
        }
        if (!"apply".equals(args[0])) throw new IllegalArgumentException("Unknown action.");
        Path prepared = Path.of(required(options, "prepared")).toAbsolutePath();
        Path migrations = Path.of(required(options, "migrations")).toAbsolutePath();
        Path pgBin = Path.of(required(options, "pg-bin")).toAbsolutePath();
        Path backup = Path.of(required(options, "backup")).toAbsolutePath();
        JsonNode manifest = JSON.readTree(prepared.resolve("manifest.json").toFile());
        checkPrepared(prepared, manifest);
        if (!Files.isDirectory(backup)) throw new IllegalArgumentException("Create a private backup directory first.");
        Path archive = backup.resolve("before-contact-import.dump");
        if (Files.exists(archive)) throw new IllegalArgumentException("Choose a new backup directory; existing backups are preserved.");
        Map<String,Long> before;
        try (Connection connection = database.connect()) {
            connection.setReadOnly(true);
            before = existingCounts(connection);
        }
        System.out.println("Backing up database and original workbook.");
        runPg(pgBin.resolve("pg_dump.exe"), database, backup.resolve("pg-dump.log"), "--format=custom", "--no-password", "--file", archive.toString());
        runPg(pgBin.resolve("pg_restore.exe"), database, backup.resolve("archive-contents.txt"), "--list", archive.toString());
        Path source = Path.of(manifest.path("source_path").asText());
        Files.copy(source, backup.resolve(source.getFileName()));
        Files.copy(prepared.resolve("manifest.json"), backup.resolve("prepared-manifest.json"));
        String testName = "aplus_contact_test_" + UUID.randomUUID().toString().replace("-", "").substring(0,16);
        Database rehearsal = database.withName(testName);
        boolean created = false;
        try {
            try (Connection root = database.connect(); Statement statement = root.createStatement()) {
                statement.execute("CREATE DATABASE " + testName + " TEMPLATE template0"); created = true;
            }
            System.out.println("Restoring backup into a disposable database for the full import rehearsal.");
            runPg(pgBin.resolve("pg_restore.exe"), rehearsal, backup.resolve("restore-rehearsal.log"), "--no-password", "--no-owner", "--no-privileges", "--exit-on-error", "--dbname", testName, archive.toString());
            migrate(rehearsal, migrations);
            Map<String,Object> rehearsed = importData(rehearsal, prepared, manifest);
            Map<String,Object> repeated = importData(rehearsal, prepared, manifest);
            if (!Boolean.TRUE.equals(repeated.get("alreadyImported"))) throw new IllegalStateException("Idempotency verification failed.");
            try (Connection connection = rehearsal.connect()) {
                if (!before.equals(existingCounts(connection))) throw new IllegalStateException("Rehearsal changed existing application record counts.");
            }
            Files.writeString(backup.resolve("rehearsal.json"), JSON.writerWithDefaultPrettyPrinter().writeValueAsString(Map.of("firstImport", rehearsed, "repeatImport", repeated, "existingRecordsPreserved", true)));
            System.out.println("Rehearsal passed: every row verified, repeat import preserved counts, existing records preserved.");
        } finally {
            // Only the disposable database created by this invocation is eligible for removal.
            if (created && testName.matches("aplus_contact_test_[a-f0-9]{16}") && !testName.equals(database.name())) {
                try (Connection root = database.connect(); Statement statement = root.createStatement()) {
                    statement.execute("DROP DATABASE " + testName + " WITH (FORCE)");
                }
            }
        }
        System.out.println("Applying verified schema and importing into " + database.name() + ".");
        migrate(database, migrations);
        Map<String,Object> result = importData(database, prepared, manifest);
        try (Connection connection = database.connect()) {
            Map<String,Long> after = existingCounts(connection);
            if (!before.equals(after)) throw new IllegalStateException("Existing application counts changed during import; inspect the backup and logs.");
            result.put("existingRecordsBefore", before); result.put("existingRecordsAfter", after);
        }
        result.put("backupDirectory", backup.toString()); result.put("database", database.name());
        result.put("sourceSha256", manifest.path("source_sha256").asText()); result.put("completedAt", Instant.now().toString());
        Files.writeString(backup.resolve("import-result.json"), JSON.writerWithDefaultPrettyPrinter().writeValueAsString(result), StandardCharsets.UTF_8);
        System.out.println(JSON.writerWithDefaultPrettyPrinter().writeValueAsString(result));
    }

    private static void checkPrepared(Path directory, JsonNode manifest) throws Exception {
        if (manifest.path("format_version").asInt() != 1) throw new IllegalArgumentException("Unsupported preparation format.");
        if (!sha256(Path.of(manifest.path("source_path").asText())).equals(manifest.path("source_sha256").asText())) throw new IllegalStateException("The original workbook changed after preparation.");
        for (String name : List.of("rows.csv", "records.csv")) {
            if (!sha256(directory.resolve(name)).equals(manifest.path("files").path(name).asText())) throw new IllegalStateException("Prepared file checksum mismatch: " + name);
        }
    }

    private static void migrate(Database database, Path migrations) {
        Flyway.configure().dataSource(database.url, database.user, database.password)
            .locations("filesystem:" + migrations.toString().replace('\\', '/'))
            .cleanDisabled(true).baselineOnMigrate(false).validateOnMigrate(true).load().migrate();
    }

    private static Map<String,Object> importData(Database database, Path prepared, JsonNode manifest) throws Exception {
        UUID importId = UUID.fromString(manifest.path("id").asText());
        try (Connection connection = database.connect()) {
            connection.setAutoCommit(false);
            try {
                execute(connection, "SELECT pg_advisory_xact_lock(171242513, 54)");
                execute(connection, "CREATE TEMP TABLE stage_contact_records (fingerprint CHAR(64) PRIMARY KEY, full_name TEXT, birth_date DATE, birth_month SMALLINT, birth_day SMALLINT, recorded_age TEXT, address TEXT, district TEXT, raw_phone TEXT, phone_e164 TEXT, issues JSONB) ON COMMIT DROP");
                execute(connection, "CREATE TEMP TABLE stage_contact_rows (sheet_name TEXT, row_number INTEGER, row_kind TEXT, fingerprint CHAR(64), cells_sha256 CHAR(64), raw_cells JSONB, PRIMARY KEY(sheet_name,row_number)) ON COMMIT DROP");
                copy(connection, "stage_contact_records", prepared.resolve("records.csv"));
                copy(connection, "stage_contact_rows", prepared.resolve("rows.csv"));
                requireCount(connection, "SELECT count(*) FROM stage_contact_records", manifest.path("unique_record_count").asLong());
                requireCount(connection, "SELECT count(*) FROM stage_contact_rows", manifest.path("source_row_count").asLong());
                requireCount(connection, "SELECT count(*) FROM stage_contact_rows WHERE row_kind='CONTACT'", manifest.path("contact_row_count").asLong());
                requireCount(connection, "SELECT count(*) FROM stage_contact_rows s LEFT JOIN stage_contact_records r ON r.fingerprint=s.fingerprint WHERE s.row_kind='CONTACT' AND r.fingerprint IS NULL", 0);
                boolean already;
                try (PreparedStatement find = connection.prepareStatement("SELECT source_sha256 FROM legacy_contact_imports WHERE id=?")) {
                    find.setObject(1, importId);
                    try (ResultSet found = find.executeQuery()) {
                        already = found.next();
                        if (already && !found.getString(1).equals(manifest.path("source_sha256").asText())) throw new IllegalStateException("Import identifier conflict.");
                    }
                }
                if (!already) {
                    try (PreparedStatement insert = connection.prepareStatement("INSERT INTO legacy_contact_imports(id,source_filename,source_sha256,sheet_count,source_row_count,contact_row_count,unique_record_count,duplicate_row_count,summary) VALUES (?,?,?,?,?,?,?,?,?::jsonb)")) {
                        insert.setObject(1, importId); insert.setString(2, manifest.path("source_filename").asText()); insert.setString(3, manifest.path("source_sha256").asText());
                        insert.setInt(4, manifest.path("sheet_count").asInt()); insert.setInt(5, manifest.path("source_row_count").asInt()); insert.setInt(6, manifest.path("contact_row_count").asInt());
                        insert.setInt(7, manifest.path("unique_record_count").asInt()); insert.setInt(8, manifest.path("duplicate_row_count").asInt()); insert.setString(9, JSON.writeValueAsString(manifest)); insert.executeUpdate();
                    }
                    execute(connection, "INSERT INTO imported_contacts(phone_e164) SELECT DISTINCT s.phone_e164 FROM stage_contact_records s WHERE s.phone_e164 IS NOT NULL AND NOT EXISTS(SELECT 1 FROM imported_child_records erased WHERE erased.source_fingerprint=s.fingerprint AND erased.issues @> '[\"ERASED\"]'::jsonb) ON CONFLICT (phone_e164) DO NOTHING");
                    execute(connection, "INSERT INTO imported_child_records(source_fingerprint,contact_id,full_name,birth_date,birth_month,birth_day,recorded_age,address,district,raw_phone,issues) SELECT s.fingerprint,c.id,s.full_name,s.birth_date,s.birth_month,s.birth_day,s.recorded_age,s.address,s.district,s.raw_phone,s.issues FROM stage_contact_records s LEFT JOIN imported_contacts c ON c.phone_e164=s.phone_e164 ON CONFLICT (source_fingerprint) DO NOTHING");
                    try (PreparedStatement insert = connection.prepareStatement("INSERT INTO legacy_contact_import_rows(import_id,sheet_name,row_number,row_kind,record_id,cells_sha256,raw_cells) SELECT ?,s.sheet_name,s.row_number,s.row_kind,r.id,s.cells_sha256,CASE WHEN r.issues @> '[\"ERASED\"]'::jsonb THEN '{}'::jsonb ELSE s.raw_cells END FROM stage_contact_rows s LEFT JOIN imported_child_records r ON r.source_fingerprint=s.fingerprint")) {
                        insert.setObject(1, importId); insert.executeUpdate();
                    }
                }
                String id = "'" + importId + "'::uuid";
                requireCount(connection, "SELECT count(*) FROM legacy_contact_import_rows WHERE import_id=" + id, manifest.path("source_row_count").asLong());
                requireCount(connection, "SELECT count(*) FROM legacy_contact_import_rows WHERE import_id=" + id + " AND row_kind='CONTACT'", manifest.path("contact_row_count").asLong());
                requireCount(connection, "SELECT count(DISTINCT record_id) FROM legacy_contact_import_rows WHERE import_id=" + id, manifest.path("unique_record_count").asLong());
                requireCount(connection, "SELECT count(DISTINCT r.contact_id) FROM imported_child_records r JOIN legacy_contact_import_rows s ON s.record_id=r.id WHERE s.import_id=" + id, Long.parseLong(scalarText(connection, "SELECT count(DISTINCT s.phone_e164) FROM stage_contact_records s JOIN imported_child_records r ON r.source_fingerprint=s.fingerprint WHERE NOT (r.issues @> '[\"ERASED\"]'::jsonb)")));
                // Compare every imported source cell and every normalized field against the prepared data.
                requireCount(connection, "SELECT count(*) FROM stage_contact_rows s LEFT JOIN legacy_contact_import_rows t ON t.import_id=" + id + " AND t.sheet_name=s.sheet_name AND t.row_number=s.row_number LEFT JOIN imported_child_records r ON r.id=t.record_id WHERE t.import_id IS NULL OR (NOT coalesce(r.issues @> '[\"ERASED\"]'::jsonb,false) AND t.raw_cells IS DISTINCT FROM s.raw_cells) OR t.cells_sha256 IS DISTINCT FROM s.cells_sha256 OR t.row_kind IS DISTINCT FROM s.row_kind OR r.source_fingerprint IS DISTINCT FROM s.fingerprint", 0);
                requireCount(connection, "SELECT count(*) FROM stage_contact_records s LEFT JOIN imported_child_records r ON r.source_fingerprint=s.fingerprint LEFT JOIN imported_contacts c ON c.id=r.contact_id WHERE r.id IS NULL OR (NOT (r.issues @> '[\"ERASED\"]'::jsonb) AND ROW(r.full_name,r.birth_date,r.birth_month,r.birth_day,r.recorded_age,r.address,r.district,r.raw_phone,r.issues,c.phone_e164) IS DISTINCT FROM ROW(s.full_name,s.birth_date,s.birth_month,s.birth_day,s.recorded_age,s.address,s.district,s.raw_phone,s.issues,s.phone_e164))", 0);
                Map<String,Object> result = new LinkedHashMap<>();
                result.put("importId", importId); result.put("alreadyImported", already);
                for (String field : List.of("sheet_count", "source_row_count", "contact_row_count", "unique_record_count", "duplicate_row_count", "unique_phone_count")) result.put(field, manifest.path(field).asLong());
                result.put("verifiedSourceRows", manifest.path("source_row_count").asLong());
                connection.commit();
                return result;
            } catch (Exception failure) {
                connection.rollback(); throw failure;
            }
        }
    }

    private static void copy(Connection connection, String table, Path file) throws Exception {
        try (Reader reader = Files.newBufferedReader(file, StandardCharsets.UTF_8)) {
            connection.unwrap(PGConnection.class).getCopyAPI().copyIn("COPY " + table + " FROM STDIN WITH (FORMAT CSV, HEADER TRUE)", reader);
        }
    }
    private static void execute(Connection connection, String sql) throws SQLException {
        try (Statement statement = connection.createStatement()) { statement.execute(sql); }
    }
    private static void requireCount(Connection connection, String sql, long expected) throws SQLException {
        try (Statement statement = connection.createStatement(); ResultSet result = statement.executeQuery(sql)) {
            result.next(); long actual = result.getLong(1);
            if (actual != expected) throw new IllegalStateException("Import reconciliation failed: expected " + expected + ", found " + actual + ".");
        }
    }
    private static String scalarText(Connection connection, String sql) throws SQLException {
        try (Statement statement = connection.createStatement(); ResultSet result = statement.executeQuery(sql)) { return result.next() ? result.getString(1) : null; }
    }
    private static Map<String,Long> existingCounts(Connection connection) throws SQLException {
        Map<String,Long> result = new LinkedHashMap<>();
        for (String table : EXISTING_TABLES) {
            try (Statement statement = connection.createStatement(); ResultSet rows = statement.executeQuery("SELECT count(*) FROM " + table)) { rows.next(); result.put(table, rows.getLong(1)); }
        }
        return result;
    }
    private static void runPg(Path executable, Database database, Path log, String... args) throws Exception {
        List<String> command = new ArrayList<>(); command.add(executable.toString()); command.addAll(List.of(args));
        ProcessBuilder process = new ProcessBuilder(command); process.environment().putAll(database.pgEnvironment());
        process.redirectErrorStream(true).redirectOutput(log.toFile());
        if (process.start().waitFor() != 0) throw new IllegalStateException(executable.getFileName() + " failed. Review the private log: " + log);
    }
    private static String sha256(Path file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream stream = Files.newInputStream(file)) { byte[] buffer = new byte[65536]; int size; while ((size = stream.read(buffer)) >= 0) digest.update(buffer, 0, size); }
        return HexFormat.of().formatHex(digest.digest());
    }
    private static Database readDatabase(String configPath) throws Exception {
        Map<?,?> datasource = Map.of();
        if (configPath != null) {
            try (InputStream stream = Files.newInputStream(Path.of(configPath))) {
                Object loaded = new Yaml(new SafeConstructor(new LoaderOptions())).load(stream);
                if (loaded instanceof Map<?,?> root && root.get("spring") instanceof Map<?,?> spring && spring.get("datasource") instanceof Map<?,?> values) datasource = values;
            }
        }
        String url = resolve(datasource.get("url"), "DB_URL", "jdbc:postgresql://localhost:5432/aplus_kids");
        String user = resolve(datasource.get("username"), "DB_USERNAME", "postgres");
        String password = resolve(datasource.get("password"), "DB_PASSWORD", null);
        if (password == null || url == null || user == null || !url.startsWith("jdbc:postgresql://")) throw new IllegalArgumentException("Configure PostgreSQL connection settings in the private YAML or environment.");
        Database result = new Database(url,user,password);
        if (result.uri().getUserInfo() != null || result.uri().getHost() == null || result.name().isBlank()) throw new IllegalArgumentException("Use a PostgreSQL JDBC URL without embedded credentials.");
        return result;
    }
    private static String resolve(Object configured, String envName, String fallback) {
        String value = configured == null ? System.getenv().getOrDefault(envName, fallback) : configured.toString();
        if (value == null) return null;
        Matcher matcher = Pattern.compile("^\\$\\{([^:}]+)(?::([^}]*))?}$").matcher(value);
        return matcher.matches() ? System.getenv().getOrDefault(matcher.group(1),matcher.group(2)) : value;
    }
    private static String required(Map<String,String> options, String name) {
        String value = options.get(name); if (value == null || value.isBlank()) throw new IllegalArgumentException("Missing --" + name); return value;
    }
}
