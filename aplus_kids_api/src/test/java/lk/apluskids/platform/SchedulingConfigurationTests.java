package lk.apluskids.platform;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;

class SchedulingConfigurationTests {
    private final ApplicationContextRunner context = new ApplicationContextRunner()
        .withUserConfiguration(SchedulingConfiguration.class);

    @Test void normalStartupRetainsScheduledWork() {
        context.run(app -> assertEquals(1, app.getBeansOfType(ScheduledAnnotationBeanPostProcessor.class).size()));
    }

    @Test void restoredDatabaseRehearsalDoesNotScheduleDeliveryOrCleanup() {
        context.withPropertyValues("aplus.background-work.enabled=false")
            .run(app -> assertTrue(app.getBeansOfType(ScheduledAnnotationBeanPostProcessor.class).isEmpty()));
    }
}
