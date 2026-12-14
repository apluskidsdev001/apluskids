package lk.apluskids.platform.navigation;

import java.time.Instant;
import java.util.*;
import lk.apluskids.platform.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class HeaderNavigationService {
    static final Set<String> MAIN = Set.of("home", "watch", "kids-zone", "market", "info");
    static final Set<String> IDS = Set.of("home", "watch", "kids-zone", "market", "info", "search", "live", "profile");
    private final HeaderNavigationRepository repository;
    public HeaderNavigationService(HeaderNavigationRepository repository) { this.repository = repository; }
    public record View(String id, String label, String destination, boolean enabled, int displayOrder, String navigationGroup, Instant updatedAt) {}
    public record PublicView(String id, String label, String destination, int displayOrder, String navigationGroup) {}
    public record Setting(String id, Boolean enabled) {}
    public record SaveRequest(List<Setting> items, List<String> order) {}
    static ApiException invalid() { return new ApiException(HttpStatus.BAD_REQUEST, "NAVIGATION_INVALID", "Supply every navigation identifier once and all five main items in order."); }
    static void validateOrder(List<String> order) {
        if (order == null || order.size() != MAIN.size() || !new HashSet<>(order).equals(MAIN)) throw invalid();
    }
    static void validateItems(List<Setting> items) {
        if (items == null || items.size() != IDS.size() || items.stream().anyMatch(i -> i == null || i.enabled() == null)
            || !new HashSet<>(items.stream().map(Setting::id).toList()).equals(IDS)) throw invalid();
    }
    private static View view(HeaderNavigationEntity n) { return new View(n.id, n.label, n.destination, n.enabled, n.displayOrder, n.navigationGroup, n.updatedAt); }
    @Transactional(readOnly = true)
    public List<View> all() { return repository.findAllByOrderByDisplayOrderAsc().stream().map(HeaderNavigationService::view).toList(); }
    @Transactional(readOnly = true)
    public List<PublicView> published() { return repository.findAllByOrderByDisplayOrderAsc().stream().filter(n -> n.enabled)
        .map(n -> new PublicView(n.id, n.label, n.destination, n.displayOrder, n.navigationGroup)).toList(); }
    @Transactional
    public List<View> save(SaveRequest request) {
        if (request == null) throw invalid();
        validateItems(request.items()); validateOrder(request.order());
        var rows = repository.lockAll();
        var now = Instant.now();
        for (var row : rows) {
            row.enabled = request.items().stream().filter(i -> i.id().equals(row.id)).findFirst().orElseThrow().enabled();
            if (MAIN.contains(row.id)) row.displayOrder = request.order().indexOf(row.id);
            row.updatedAt = now;
        }
        return rows.stream().sorted(Comparator.comparingInt(n -> n.displayOrder)).map(HeaderNavigationService::view).toList();
    }
    @Transactional
    public List<View> visibility(String id, Boolean enabled) {
        if (!IDS.contains(id) || enabled == null) throw invalid();
        var rows = repository.lockAll();
        var row = rows.stream().filter(n -> n.id.equals(id)).findFirst().orElseThrow();
        row.enabled = enabled; row.updatedAt = Instant.now();
        return rows.stream().sorted(Comparator.comparingInt(n -> n.displayOrder)).map(HeaderNavigationService::view).toList();
    }
    @Transactional
    public List<View> order(List<String> order) {
        validateOrder(order);
        var rows = repository.lockAll();
        for (var row : rows) if (MAIN.contains(row.id)) { row.displayOrder = order.indexOf(row.id); row.updatedAt = Instant.now(); }
        return rows.stream().sorted(Comparator.comparingInt(n -> n.displayOrder)).map(HeaderNavigationService::view).toList();
    }
}
