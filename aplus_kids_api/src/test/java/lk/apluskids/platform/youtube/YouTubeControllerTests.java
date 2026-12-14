package lk.apluskids.platform.youtube;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static lk.apluskids.platform.youtube.YouTubeModels.*;
import java.util.List;
import java.util.UUID;
import lk.apluskids.platform.common.error.GlobalExceptionHandler;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
class YouTubeControllerTests {
    @Test void secretRequestDeserializationWorksButOnlySuperAdminCanTest()throws Exception{var service=mock(YouTubeIntegrationService.class);var mvc=MockMvcBuilders.standaloneSetup(new YouTubeAdminController(service,mock(YouTubeStore.class),mock(YouTubeJobs.class))).setControllerAdvice(new GlobalExceptionHandler()).build();String json="{\"apiKey\":\"synthetic_test_key_123456789\"}";mvc.perform(post("/api/v1/admin/youtube/configurations/test").principal(auth("ROLE_ADMIN")).contentType("application/json").content(json)).andExpect(status().isForbidden());verifyNoInteractions(service);mvc.perform(post("/api/v1/admin/youtube/configurations/test").principal(auth("ROLE_SUPER_ADMIN")).contentType("application/json").content(json)).andExpect(status().isOk()).andExpect(jsonPath("$.valid").value(true)).andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("synthetic_test_key"))));verify(service).test("synthetic_test_key_123456789");}
    @Test void publicCatalogueReadsDatabaseAndAlwaysUsesPublicVisibilityScope()throws Exception{var store=mock(YouTubeStore.class);when(store.videos(any(),eq(false))).thenReturn(new Page<>(List.of(),0,0,20,0,true));var mvc=MockMvcBuilders.standaloneSetup(new YouTubePublicController(store)).build();mvc.perform(get("/api/v1/youtube/videos").param("search","සිංහල").param("featured","true").param("status","hidden")).andExpect(status().isOk()).andExpect(header().string("Cache-Control","max-age=15, public")).andExpect(jsonPath("$.catalogConfigured").value(true)).andExpect(jsonPath("$.items").isEmpty());verify(store).videos(argThat(q->q.search().equals("සිංහල")&&q.status().equals("featured")),eq(false));}
    private JwtAuthenticationToken auth(String role){return new JwtAuthenticationToken(Jwt.withTokenValue("test").header("alg","HS256").subject(UUID.randomUUID().toString()).claim("roles",List.of(role)).build(),List.of(new SimpleGrantedAuthority(role)));}
}
