package lk.apluskids.platform.kidschamp;

import static org.mockito.Mockito.*;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class KidsChampZipStartupTests {
    @Test void privateMigrationRehearsalDoesNotResumeZipJobsAtStartup() {
        var service = mock(KidsChampAdminService.class);
        var listener = new KidsChampZipProcessingListener(service);
        ReflectionTestUtils.setField(listener, "backgroundWorkEnabled", false);
        listener.resumeAtStartup();
        verifyNoInteractions(service);
    }

    @Test void normalStartupStillResumesPendingZipJobs() {
        var service = mock(KidsChampAdminService.class);
        new KidsChampZipProcessingListener(service).resumeAtStartup();
        verify(service).processAutomaticZips();
    }
}
