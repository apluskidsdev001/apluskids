package lk.apluskids.platform.sitecontent;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.Map;
import lk.apluskids.platform.common.error.ApiException;
import lk.apluskids.platform.common.error.GlobalExceptionHandler;
import lk.apluskids.platform.security.PublicRequestRateLimitFilter;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class WatchVideoViewControllerTests {
    private static final String ID = "5U8KT4cPSe8";

    @Test void exposesOnlyAggregateTotalsAndAPlaybackStartIncrement() throws Exception {
        var service = mock(WatchVideoViewService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new WatchVideoViewController(service)).setControllerAdvice(new GlobalExceptionHandler()).build();
        when(service.totals(ID)).thenReturn(Map.of(ID, 17L));
        when(service.recordStart(ID)).thenReturn(18L);
        mvc.perform(get("/api/v1/watch/views").param("ids", ID)).andExpect(status().isOk())
            .andExpect(header().string("Cache-Control", "no-store")).andExpect(jsonPath("$.counts['" + ID + "']").value(17));
        mvc.perform(post("/api/v1/watch/views/" + ID)).andExpect(status().isOk())
            .andExpect(jsonPath("$.videoId").value(ID)).andExpect(jsonPath("$.views").value(18));
        verify(service).recordStart(ID);
    }

    @Test void rejectsAHiddenVideoWithoutChangingOtherEndpoints() throws Exception {
        var service = mock(WatchVideoViewService.class);
        var mvc = MockMvcBuilders.standaloneSetup(new WatchVideoViewController(service)).setControllerAdvice(new GlobalExceptionHandler()).build();
        when(service.recordStart(ID)).thenThrow(new ApiException(HttpStatus.NOT_FOUND, "WATCH_VIDEO_NOT_PUBLISHED", "Not published"));
        mvc.perform(post("/api/v1/watch/views/" + ID)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("WATCH_VIDEO_NOT_PUBLISHED"));
        MockMvcBuilders.standaloneSetup(new WatchVideoViewController(service)).build().perform(delete("/api/v1/watch/views/" + ID)).andExpect(status().isMethodNotAllowed());
    }

    @Test void publicReadAndIncrementBudgetsAreSeparateAndExistingPoliciesStayIntact() {
        var filter = new PublicRequestRateLimitFilter();
        var read = filter.resolvePolicy(new MockHttpServletRequest("GET", "/api/v1/watch/views"));
        var write = filter.resolvePolicy(new MockHttpServletRequest("POST", "/api/v1/watch/views/" + ID));
        assertEquals("WATCH_VIEW_TOTALS", read.category());
        assertEquals("WATCH_VIEW_START", write.category());
        assertEquals(120, write.limitPerMinute());
        assertNull(filter.resolvePolicy(new MockHttpServletRequest("OPTIONS", "/api/v1/watch/views/" + ID)));
        assertEquals("AUTH", filter.resolvePolicy(new MockHttpServletRequest("POST", "/api/v1/auth/login")).category());
    }
}
