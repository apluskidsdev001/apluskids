package lk.apluskids.platform.sitecontent;

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.internal.parser.ParsingContext;
import org.flywaydb.core.internal.resource.StringResource;
import org.flywaydb.core.internal.sqlscript.SqlStatement;
import org.flywaydb.database.postgresql.PostgreSQLParser;
import org.junit.jupiter.api.Test;

/** Exercises Flyway's real parser without opening a database or starting Spring. */
class InfoPageMigrationParsingTests {
    private String migration() throws IOException {
        try (var stream = getClass().getResourceAsStream("/db/migration/V53__seed_info_page_content.sql")) {
            assertNotNull(stream, "The Info page seed must be packaged as a migration");
            return new String(stream.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private List<SqlStatement> parse(String sql) {
        var configuration = Flyway.configure().placeholderReplacement(true);
        var parser = new PostgreSQLParser(configuration, new ParsingContext());
        var statements = new ArrayList<SqlStatement>();
        try (var iterator = parser.parse(new StringResource(sql))) {
            while (iterator.hasNext()) statements.add(iterator.next());
        }
        return statements;
    }

    @Test
    void infoSeedParsesWithNormalPlaceholderReplacementEnabled() throws IOException {
        var statements = parse(migration());
        assertEquals(1, statements.size());
        var statement = statements.getFirst();
        assertTrue(statement.canExecuteInTransaction());
        assertTrue(statement.getSql().contains("aplus-published-info-content"));
        assertTrue(statement.getSql().contains("ON CONFLICT (content_key) DO NOTHING"));
    }

    @Test
    void adjacentQuoteDelimiterAndJsonBraceReproduceTheStartupFailure() throws IOException {
        var original = migration().replace("$info$\n{", "$info${");
        assertTrue(original.contains("${"));
        var error = assertThrows(FlywayException.class, () -> parse(original));
        assertTrue(error.getMessage().contains("No value provided for placeholder"));
    }
}
