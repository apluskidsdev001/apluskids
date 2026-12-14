package lk.apluskids.platform.adminmanagement;

import java.nio.file.*;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
@Profile("bootstrap")
public class SuperAdminBootstrapRunner implements ApplicationRunner {
    private final SuperAdminBootstrapService service;
    private final Environment environment;
    public SuperAdminBootstrapRunner(SuperAdminBootstrapService service,Environment environment){this.service=service;this.environment=environment;}
    @Override public void run(ApplicationArguments args) throws Exception {
        if(!environment.getProperty("aplus.bootstrap.enabled",Boolean.class,false))return;
        if(environment.getProperty("aplus.mail.from","").isBlank())throw new IllegalStateException("BOOTSTRAP_MAIL_REQUIRED: configure invitation email delivery.");
        String password=System.getenv("SUPER_ADMIN_BOOTSTRAP_PASSWORD");
        String file=System.getenv("SUPER_ADMIN_BOOTSTRAP_PASSWORD_FILE");
        if(file!=null&&!file.isBlank())password=Files.readString(Path.of(file)).stripTrailing();
        try {
            service.initialize(true,System.getenv("SUPER_ADMIN_BOOTSTRAP_EMAIL"),System.getenv("SUPER_ADMIN_BOOTSTRAP_NAME"),System.getenv("SUPER_ADMIN_BOOTSTRAP_PHONE"),password);
        } catch (RuntimeException failure) {
            // Mail/provider exceptions may include the email body. Never attach that cause to startup logs.
            if (failure instanceof IllegalStateException && failure.getMessage()!=null && failure.getMessage().startsWith("BOOTSTRAP_"))
                throw new IllegalStateException(failure.getMessage());
            throw new IllegalStateException("BOOTSTRAP_FAILED: inspect configuration; if an invitation was committed, use invitation resend.");
        }
        // Never print arguments, environment, identity, password, code or token.
    }
}
