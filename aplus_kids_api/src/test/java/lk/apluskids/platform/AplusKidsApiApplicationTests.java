package lk.apluskids.platform;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties="spring.config.location=classpath:/application-reconciliation.yml")
@org.springframework.context.annotation.Import(lk.apluskids.platform.kidschamp.FinalTestIsolation.class)
class AplusKidsApiApplicationTests {

	@Test
	void contextLoads() {
	}

}
