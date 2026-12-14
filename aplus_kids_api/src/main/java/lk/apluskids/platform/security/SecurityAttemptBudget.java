package lk.apluskids.platform.security;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.http.HttpStatus;
import lk.apluskids.platform.common.error.ApiException;
/** A bounded 15-minute account/purpose budget that cannot roll back with a rejected request or reset on resend. */
@Service
public class SecurityAttemptBudget {
 private final JdbcTemplate jdbc;
 public SecurityAttemptBudget(JdbcTemplate jdbc){this.jdbc=jdbc;}
 @Transactional(propagation=Propagation.REQUIRES_NEW)
 public void attempt(UUID user,String purpose){
  var accepted=jdbc.query("""
   INSERT INTO security_attempt_budgets(user_public_id,purpose,attempts,window_started_at)
   VALUES (?,?,1,current_timestamp)
   ON CONFLICT (user_public_id,purpose) DO UPDATE SET
    attempts=CASE WHEN security_attempt_budgets.window_started_at <= current_timestamp-interval '15 minutes' THEN 1 ELSE security_attempt_budgets.attempts+1 END,
    window_started_at=CASE WHEN security_attempt_budgets.window_started_at <= current_timestamp-interval '15 minutes' THEN current_timestamp ELSE security_attempt_budgets.window_started_at END
   WHERE security_attempt_budgets.attempts < 5 OR security_attempt_budgets.window_started_at <= current_timestamp-interval '15 minutes'
   RETURNING attempts
   """,(rs,row)->rs.getInt(1),user,purpose);
  if(accepted.isEmpty())throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,"SECURITY_ATTEMPTS_EXCEEDED","Too many attempts. Wait 15 minutes and try again.");
 }
}
