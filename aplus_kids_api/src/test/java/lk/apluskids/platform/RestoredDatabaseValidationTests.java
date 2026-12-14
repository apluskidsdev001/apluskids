package lk.apluskids.platform;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import lk.apluskids.platform.kidschamp.FinalTestIsolation;
import org.flywaydb.core.Flyway;
@SpringBootTest(properties="spring.config.location=classpath:/application-reconciliation.yml")
@Import(FinalTestIsolation.class)
class RestoredDatabaseValidationTests {
 @Autowired Flyway flyway;
 @Test void existingSchemaValidatesAndNoMigrationRemains(){flyway.validate();assertNotNull(flyway.info().current());assertEquals(0,flyway.info().pending().length);}
}
