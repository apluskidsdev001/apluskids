package lk.apluskids.platform;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
@Configuration
@Profile("!bootstrap")
@ConditionalOnProperty(prefix="aplus.background-work", name="enabled", havingValue="true", matchIfMissing=true)
@EnableScheduling
class SchedulingConfiguration { }
