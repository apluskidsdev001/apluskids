package lk.apluskids.platform.sitecontent;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.kidschamp.KidsChampAdminService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

class PublishedSiteContentSecurityTests {

    @SuppressWarnings("unchecked")
    private PublishedSiteContentController controller(PublishedSiteContentRepository repo) {
        ObjectProvider<KidsChampAdminService> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(null);
        return new PublishedSiteContentController(repo, provider);
    }

    private JwtAuthenticationToken adminAuth() {
        Jwt jwt = Jwt.withTokenValue("token")
            .header("alg", "HS256")
            .subject(UUID.randomUUID().toString())
            .claim("roles", List.of("ROLE_ADMIN"))
            .issuedAt(Instant.now())
            .expiresAt(Instant.now().plusSeconds(300))
            .build();
        return new JwtAuthenticationToken(jwt);
    }

    @Test
    void rejectsUnsafeUrlSchemesAndProtocolRelativeLinks() {
        PublishedSiteContentRepository repo = mock(PublishedSiteContentRepository.class);
        PublishedSiteContentController ctrl = controller(repo);

        List<String> maliciousPayloads = List.of(
            "{\"hero\":{\"ctaHref\":\"javascript:alert(1)\"}}",
            "{\"links\":[{\"url\":\"   JaVaScRiPt:void(0)\"}]}",
            "{\"banner\":{\"imageUrl\":\"data:text/html,<script>alert(1)</script>\"}}",
            "{\"card\":{\"link\":\"//evil.example/phish\"}}",
            "{\"card\":{\"href\":\"vbscript:msgbox(1)\"}}",
            "{\"card\":{\"videoUrl\":\"file:///etc/passwd\"}}"
        );

        for (String payload : maliciousPayloads) {
            ApiException ex = assertThrows(
                ApiException.class,
                () -> ctrl.publish(adminAuth(), "home", new PublishedSiteContentController.Request(payload)),
                "Expected rejection for payload: " + payload
            );
            assertEquals("CONTENT_UNSAFE_URL", ex.getCode());
        }
        verify(repo, never()).save(any());
    }

    @Test
    void acceptsSafeHttpRelativeMailtoAndTelUrls() {
        PublishedSiteContentRepository repo = mock(PublishedSiteContentRepository.class);
        when(repo.findById("home")).thenReturn(Optional.empty());
        when(repo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        PublishedSiteContentController ctrl = controller(repo);

        String validPayload = "{\"links\":[{\"href\":\"/watch\"},{\"href\":\"#contact\"},{\"url\":\"https://apluskids.lk/about\"},{\"emailLink\":\"mailto:hello@apluskids.lk\"},{\"phoneHref\":\"tel:+94112223344\"}]}";
        var result = ctrl.publish(adminAuth(), "home", new PublishedSiteContentController.Request(validPayload));

        assertEquals(validPayload, result.payload());
        verify(repo).save(any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void publishesWithNonNullAuditEntityIdAndAllowsColonsInTextLabels() {
        PublishedSiteContentRepository repo = mock(PublishedSiteContentRepository.class);
        when(repo.findById("aplus-published-watch-copy")).thenReturn(Optional.empty());
        when(repo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        KidsChampAdminService audit = mock(KidsChampAdminService.class);
        ObjectProvider<KidsChampAdminService> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(audit);
        PublishedSiteContentController ctrl = new PublishedSiteContentController(repo, provider);

        String watchCopyPayload = "{\"pageTitle\":\"Explore A Plus TV\",\"layout\":{\"allVideosTitle\":\"Watch: All Videos\",\"featuredVideoIds\":[\"vid-1\"]},\"linkLabel\":\"Live: Now\"}";
        var result = ctrl.publish(adminAuth(), "aplus-published-watch-copy", new PublishedSiteContentController.Request(watchCopyPayload));

        assertEquals(watchCopyPayload, result.payload());
        verify(audit).auditAdministratorAction(any(UUID.class), eq("SITE_CONTENT_PUBLISHED"), eq("SITE_CONTENT"), notNull(), contains("aplus-published-watch-copy"));
    }
}
