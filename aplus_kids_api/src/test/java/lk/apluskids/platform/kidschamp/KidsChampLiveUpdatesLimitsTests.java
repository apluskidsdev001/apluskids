package lk.apluskids.platform.kidschamp;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class KidsChampLiveUpdatesLimitsTests {
    @Test void boundsClientsAndAllowsOtherClients() {
        var updates = new KidsChampLiveUpdates();
        ReflectionTestUtils.setField(updates,"maxPerClient",1);
        assertEquals(300000L,updates.connectPublic("a").getTimeout());
        assertThrows(ResponseStatusException.class,()->updates.connectPublic("a"));
        assertNotNull(updates.connectPublic("b"));
    }
    @Test void publicPoolExhaustionDoesNotBlockAdministratorsAndAdminPoolIsBounded() {
        var updates = new KidsChampLiveUpdates();
        ReflectionTestUtils.setField(updates,"maxConnections",1);
        ReflectionTestUtils.setField(updates,"maxAdminConnections",1);
        updates.connectPublic("a");
        assertThrows(ResponseStatusException.class,()->updates.connectPublic("b"));
        assertNotNull(updates.connectAdmin());
        assertThrows(ResponseStatusException.class,()->updates.connectAdmin());
    }
    @SuppressWarnings("unchecked")
    @Test void expirationReleasesCapacityAndAllowsReconnect() {
        var updates = new KidsChampLiveUpdates();
        ReflectionTestUtils.setField(updates,"maxConnections",1);
        SseEmitter emitter=updates.connectPublic("a");
        Map<SseEmitter,Long> deadlines=(Map<SseEmitter,Long>)ReflectionTestUtils.getField(updates,"deadlines");
        deadlines.put(emitter,System.nanoTime()-1);
        updates.heartbeat();
        assertNotNull(updates.connectPublic("a"));
        assertEquals(1,deadlines.size());
    }
}
