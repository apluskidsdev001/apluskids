package lk.apluskids.platform.navigation;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.*;
import lk.apluskids.platform.common.error.ApiException;
import org.junit.jupiter.api.*;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

class HeaderNavigationTests {
    HeaderNavigationRepository repository;
    HeaderNavigationService service;
    List<HeaderNavigationEntity> rows;
    final List<String> order = List.of("home", "watch", "kids-zone", "market", "info");
    @BeforeEach void setup() {
        repository = mock(HeaderNavigationRepository.class);
        service = new HeaderNavigationService(repository);
        rows = new ArrayList<>();
        var ids = new ArrayList<>(order); ids.addAll(List.of("search", "live", "profile"));
        for (int i = 0; i < ids.size(); i++) {
            var row = new HeaderNavigationEntity(); row.id = ids.get(i); row.label = row.id;
            row.destination = row.id.equals("home") ? "/" : row.id.equals("live") ? "/watch" : "/" + row.id;
            row.enabled = true; row.displayOrder = i; row.navigationGroup = i < 5 ? "main" : "actions"; row.updatedAt = Instant.now(); rows.add(row);
        }
        when(repository.lockAll()).thenReturn(rows);
        when(repository.findAllByOrderByDisplayOrderAsc()).thenAnswer(i -> rows.stream().sorted(Comparator.comparingInt(n -> n.displayOrder)).toList());
    }
    @Test void disablingAndRestoringWatchPreservesDestinationAndOrder() {
        service.visibility("watch", false);
        assertTrue(service.published().stream().noneMatch(n -> n.id().equals("watch")));
        service.visibility("watch", true);
        var watch = service.published().get(1);
        assertEquals("watch", watch.id()); assertEquals("/watch", watch.destination());
    }
    @Test void allActionsCanBeHiddenIndependently() {
        for (var id : List.of("search", "live", "profile")) service.visibility(id, false);
        assertEquals(order, service.published().stream().map(HeaderNavigationService.PublicView::id).toList());
        service.visibility("live", true); assertEquals(6, service.published().size());
    }
    @Test void atomicSaveOrdersDisabledItemsToo() {
        var settings = rows.stream().map(n -> new HeaderNavigationService.Setting(n.id, !n.id.equals("watch"))).toList();
        var reversed = List.of("info", "market", "kids-zone", "watch", "home");
        service.save(new HeaderNavigationService.SaveRequest(settings, reversed));
        assertEquals("info", service.all().getFirst().id());
        service.visibility("watch", true); assertEquals("watch", service.published().get(3).id());
        assertEquals("search", service.all().get(5).id());
    }
    @Test void malformedUpdatesAreRejectedBeforeAnyMutation() {
        for (var invalid : List.of(List.of("watch"), List.of("home", "watch", "watch", "market", "info"), List.of("home", "watch", "javascript:alert(1)", "market", "info"))) assertThrows(ApiException.class, () -> service.order(invalid));
        assertThrows(ApiException.class, () -> service.visibility("unknown", true));
        assertThrows(ApiException.class, () -> service.visibility("watch", null));
        assertThrows(ApiException.class, () -> service.save(new HeaderNavigationService.SaveRequest(List.of(), order)));
        verify(repository, never()).lockAll();
    }
    @Test void unauthenticatedAndFamilyRequestsCannotReadOrWriteAdminSettings() {
        var controller = new HeaderNavigationController(service);
        for (var auth : Arrays.asList(null, token("ROLE_USER"))) {
            assertThrows(ApiException.class, () -> controller.all(auth));
            assertThrows(ApiException.class, () -> controller.save(auth, null));
            assertThrows(ApiException.class, () -> controller.order(auth, new HeaderNavigationController.Order(order)));
            assertThrows(ApiException.class, () -> controller.visibility(auth, "watch", new HeaderNavigationController.Visibility(false)));
        }
        verifyNoInteractions(repository);
    }
    @Test void bothAdministratorRolesCanManageSettingsAndPublicReadIsAnonymous() {
        var controller = new HeaderNavigationController(service);
        assertEquals(8, controller.published().getBody().size());
        for (var role : List.of("ROLE_ADMIN", "ROLE_SUPER_ADMIN")) assertEquals(8, controller.all(token(role)).size());
    }
    JwtAuthenticationToken token(String role) { return new JwtAuthenticationToken(Jwt.withTokenValue("test").header("alg", "HS256").subject(UUID.randomUUID().toString()).claim("roles", List.of(role)).build()); }
}
