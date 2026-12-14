package lk.apluskids.platform.directory;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import static lk.apluskids.platform.directory.DirectorySupport.*;

@Component
@Profile("!bootstrap")
@ConditionalOnProperty(prefix = "aplus.background-work", name = "enabled", havingValue = "true", matchIfMissing = true)
public class DirectoryJobWorker {
    private static final Logger log = LoggerFactory.getLogger(DirectoryJobWorker.class);
    final DirectorySupport db;
    final DirectoryApprovals approvals;

    public DirectoryJobWorker(DirectorySupport db, DirectoryApprovals approvals) {
        this.db = db;
        this.approvals = approvals;
    }

    @Scheduled(fixedDelayString = "${app.directory.job-delay-ms:1500}", initialDelay = 10000)
    public void tick() {
        db.jdbc.update("UPDATE directory_approvals SET status='EXPIRED' WHERE status IN ('PENDING','APPROVED') AND expires_at<=now()");
        var rows = db.rows("SELECT id FROM directory_approvals WHERE status IN ('APPROVED','APPLYING') AND action<>'ACCOUNT_PURGE' ORDER BY created_at LIMIT 5");
        for (var row : rows) {
            var id = uuid(row.get("id"));
            try {
                if (approvals.work(id)) return;
            } catch (RuntimeException error) {
                log.error("Directory approval {} failed ({}). The current chunk was rolled back.", id, error.getClass().getSimpleName());
                db.jdbc.update(
                    "UPDATE directory_approvals SET status=CASE WHEN processed>0 THEN 'PARTIAL' ELSE 'FAILED' END,result='Could not apply this request. No changes from the failed chunk were kept. Review current records and submit a new request.' WHERE id=? AND status IN ('APPROVED','APPLYING')",
                    id
                );
                return;
            }
        }
    }
}
