package lk.apluskids.platform;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;

@SpringBootApplication
@EnableAsync
public class AplusKidsApiApplication {

	public static void main(String[] args) {
		var context = SpringApplication.run(AplusKidsApiApplication.class, args);
        if (context.getEnvironment().matchesProfiles("bootstrap")) SpringApplication.exit(context);
	}

}
