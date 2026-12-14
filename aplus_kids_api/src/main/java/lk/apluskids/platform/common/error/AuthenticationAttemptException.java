package lk.apluskids.platform.common.error;
import org.springframework.http.HttpStatus;
/** Only failed-attempt bookkeeping may commit when this exception is thrown. */
public final class AuthenticationAttemptException extends ApiException {
    public AuthenticationAttemptException(HttpStatus status, String code, String message) { super(status,code,message); }
}
