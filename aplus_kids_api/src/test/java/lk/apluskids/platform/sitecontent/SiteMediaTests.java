package lk.apluskids.platform.sitecontent;

import static org.junit.jupiter.api.Assertions.*;
import java.nio.file.*;
import java.util.List;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import lk.apluskids.platform.common.error.ApiException;

class SiteMediaTests {
    @TempDir Path directory;
    SiteMediaController controller;
    @BeforeEach void setup() { controller = new SiteMediaController(directory.toString()); }
    JwtAuthenticationToken admin() { return new JwtAuthenticationToken(Jwt.withTokenValue("test").header("alg", "HS256").claim("roles", List.of("ROLE_ADMIN")).build()); }
    MockMultipartFile video() { return new MockMultipartFile("file", "../hero.mp4", "video/mp4", new byte[] {0,0,0,16,102,116,121,112,105,115,111,109,0,0,0,0}); }
    @Test void uploadedFileCanBeReadAfterControllerRestartAndReplacementKeepsOldFile() throws Exception {
        var first = controller.upload(admin(), video()); var second = controller.upload(admin(), video());
        assertNotEquals(first.url(), second.url());
        var restarted = new SiteMediaController(directory.toString());
        for (var item : List.of(first, second)) {
            var response = restarted.read(item.url().substring(item.url().lastIndexOf('/') + 1));
            assertEquals(200, response.getStatusCode().value());
            assertArrayEquals(video().getBytes(), response.getBody().getContentAsByteArray());
            assertEquals("video/mp4", response.getHeaders().getContentType().toString());
        }
    }
    @Test void anonymousUploadIsRejected() { assertThrows(ApiException.class, () -> controller.upload(null, video())); }
    @Test void executableAndFakeMediaAreRejected() {
        for (String type : List.of("image/svg+xml", "text/html", "video/mp4", "image/png")) assertThrows(ApiException.class, () -> controller.upload(admin(), new MockMultipartFile("file", "bad", type, "<script>bad</script>".getBytes())));
    }
    @Test void traversalAndMissingFilesAreNotServed() { for (String name : List.of("../application-local.yml", "a.mp4", "00000000-0000-0000-0000-000000000000.mp4")) assertEquals(404, controller.read(name).getStatusCode().value()); }
}
