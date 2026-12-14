package lk.apluskids.platform.importedcontacts;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.List;
import lk.apluskids.platform.common.error.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

class ImportedContactsAdminControllerTests {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ImportedContactsAdminController controller = new ImportedContactsAdminController(jdbc);

    private JwtAuthenticationToken token(String role) {
        return new JwtAuthenticationToken(Jwt.withTokenValue("test-token").header("alg","none")
            .subject("00000000-0000-0000-0000-000000000001").claim("roles",List.of(role)).build());
    }

    @Test void rejectsNonAdministratorsBeforeReadingPrivateContacts() {
        ApiException error = assertThrows(ApiException.class, () -> controller.summary(token("ROLE_USER")));
        assertEquals("ADMIN_REQUIRED", error.getCode());
        assertThrows(ApiException.class, () -> controller.records(token("ROLE_USER"),"","",0,false,0,50));
        assertThrows(ApiException.class, () -> controller.summary(null));
        verifyNoInteractions(jdbc);
    }

    @Test void rejectsUnboundedPagesAndInvalidFiltersBeforeQuerying() {
        var admin = token("ROLE_ADMIN");
        assertThrows(ApiException.class, () -> controller.records(admin,"","",0,false,-1,50));
        assertThrows(ApiException.class, () -> controller.records(admin,"","",0,false,0,101));
        assertThrows(ApiException.class, () -> controller.records(admin,"","",13,false,0,50));
        assertThrows(ApiException.class, () -> controller.records(admin,"x".repeat(151),"",0,false,0,50));
        verifyNoInteractions(jdbc);
    }
}
