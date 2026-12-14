package lk.apluskids.platform.directory;

import java.nio.file.*;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="spring.config.location=classpath:/application-reconciliation.yml")
@Import(lk.apluskids.platform.kidschamp.FinalTestIsolation.class)
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named="APLUS_DIRECTORY_TEST_DB",matches="aplus_directory_test_[a-f0-9]{16}")
@Transactional
class DirectoryApplicationTests {
    @DynamicPropertySource static void configure(DynamicPropertyRegistry registry)throws Exception{
        DriverManagerDataSource ds=(DriverManagerDataSource)new DirectoryPostgresTests.Config().ds();
        Path storage=Files.createTempDirectory("apluskids-directory-http-test-");
        registry.add("spring.datasource.url",ds::getUrl);registry.add("spring.datasource.username",ds::getUsername);registry.add("spring.datasource.password",ds::getPassword);
        registry.add("aplus.kids-champ.storage-path",()->storage.resolve("kids-champ").toString());registry.add("aplus.advertisements.storage-path",()->storage.resolve("advertisements").toString());registry.add("aplus.special-events.storage-path",()->storage.resolve("events").toString());
    }
    @Autowired MockMvc mvc;@Autowired JdbcTemplate jdbc;
    private org.springframework.test.web.servlet.request.RequestPostProcessor admin(){
        UUID id=UUID.randomUUID();
        Long pk=jdbc.queryForObject("INSERT INTO users(public_id,account_holder_name,email,phone_e164,password_hash,status,email_verified_at,credentials_changed_at) VALUES(?,'Directory HTTP test administrator',?,?,'NOT_A_LOGIN_HASH','ACTIVE',now(),now()) RETURNING id",Long.class,id,id+"@example.invalid","+"+Long.toUnsignedString(id.getMostSignificantBits()).substring(0,14));
        jdbc.update("INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE name='ROLE_SUPER_ADMIN'",pk);
        return jwt().jwt(token->token.subject(id.toString()).issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(300)).claim("roles",List.of("ROLE_SUPER_ADMIN")));
    }
    @Test void realSecurityAndJsonBindingExposeDirectoryOnlyToAdministrators()throws Exception{
        mvc.perform(get("/api/v1/admin/directory/metadata")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/directory/metadata").with(admin())).andExpect(status().isOk()).andExpect(jsonPath("$.provinces.length()").value(9)).andExpect(jsonPath("$.actor.canApprove").value(true));
        mvc.perform(post("/api/v1/admin/directory/query").with(admin()).contentType(MediaType.APPLICATION_JSON).content("{\"filters\":{\"source\":\"IMPORTED\"},\"size\":2}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(129286)).andExpect(jsonPath("$.records.length()").value(2)).andExpect(jsonPath("$.records[0].methods").isArray());
        mvc.perform(post("/api/v1/admin/directory/analytics").with(admin()).contentType(MediaType.APPLICATION_JSON).content("{\"source\":\"IMPORTED\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.summary.records").value(129286)).andExpect(jsonPath("$.summary.mapped_province").value(56763));
    }
    @Test void oldAccountDeletionRouteRequiresApprovalEvenWithAValidSuperAdminToken()throws Exception{
        mvc.perform(delete("/api/v1/admin/account-management/accounts/00000000-0000-4000-8000-000000000001").with(admin()).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"guard probe\"}"))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("DIRECTORY_CONFLICT"));
        mvc.perform(post("/api/v1/admin/kids-champ/guests/merge").with(admin()).contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isConflict());
    }
    @Test void catalogueIsPublicAndMalformedPrivateFiltersAreRejected()throws Exception{
        mvc.perform(get("/api/v1/locations")).andExpect(status().isOk()).andExpect(jsonPath("$.districts.length()").value(25));
        mvc.perform(post("/api/v1/admin/directory/query").with(admin()).contentType(MediaType.APPLICATION_JSON).content("{\"filters\":{\"birthYear\":\"invalid\"}}"))
            .andExpect(status().isBadRequest());
    }
}
