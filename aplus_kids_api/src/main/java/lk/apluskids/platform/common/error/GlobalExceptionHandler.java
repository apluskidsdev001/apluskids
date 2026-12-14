package lk.apluskids.platform.common.error;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(ApiException.class)
    ResponseEntity<ApiError> handleApi(ApiException exception, HttpServletRequest request) {
        return ResponseEntity.status(exception.getStatus()).body(error(
            exception.getCode(), exception.getMessage(), null, request
        ));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException exception, HttpServletRequest request) {
        List<ApiError.FieldErrorItem> fields = exception.getBindingResult().getFieldErrors().stream()
            .map(this::fieldError)
            .toList();
        return ResponseEntity.badRequest().body(error(
            "VALIDATION_FAILED", "Some information needs to be corrected.", fields, request
        ));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ApiError> handleUnreadableMessage(
        HttpMessageNotReadableException exception,
        HttpServletRequest request
    ) {
        return ResponseEntity.badRequest().body(error(
            "INVALID_REQUEST_BODY",
            "The request body contains an invalid or unsupported value.",
            null,
            request
        ));
    }

    @ExceptionHandler({
        MethodArgumentTypeMismatchException.class,
        MissingServletRequestParameterException.class,
        MissingServletRequestPartException.class
    })
    ResponseEntity<ApiError> handleBadParameters(Exception exception, HttpServletRequest request) {
        return ResponseEntity.badRequest().body(error(
            "INVALID_REQUEST_PARAMETER",
            "A required request parameter or value is missing or invalid.",
            null,
            request
        ));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<ApiError> handleMaxUploadSize(MaxUploadSizeExceededException exception, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(error(
            "UPLOAD_TOO_LARGE",
            "The uploaded file exceeds the maximum allowed size.",
            null,
            request
        ));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ApiError> handleNotFound(NoResourceFoundException exception, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(error(
            "NOT_FOUND",
            "The requested resource was not found.",
            null,
            request
        ));
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ApiError> handleMethodNotAllowed(HttpRequestMethodNotSupportedException exception, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).body(error(
            "METHOD_NOT_ALLOWED",
            "This request method is not supported for this endpoint.",
            null,
            request
        ));
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<ApiError> handleMediaTypeNotSupported(HttpMediaTypeNotSupportedException exception, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.UNSUPPORTED_MEDIA_TYPE).body(error(
            "UNSUPPORTED_MEDIA_TYPE",
            "The request content type is not supported.",
            null,
            request
        ));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiError> handleConflict(DataIntegrityViolationException exception, HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(error(
            "DATA_CONFLICT",
            "This change conflicts with existing data. Refresh and try again.",
            null,
            request
        ));
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<ApiError> handleStatus(ResponseStatusException exception, HttpServletRequest request) {
        HttpStatusCode status = exception.getStatusCode();
        HttpStatus resolved = HttpStatus.resolve(status.value());
        String code = resolved != null ? resolved.name() : "REQUEST_FAILED";
        String message = status.is5xxServerError()
            ? "The service is temporarily unavailable."
            : (exception.getReason() != null && !exception.getReason().isBlank() ? exception.getReason() : "The request could not be completed.");
        return ResponseEntity.status(status).body(error(code, message, null, request));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> handleUnexpected(Exception exception, HttpServletRequest request) {
        org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler.class).error(
            "Unexpected request failure: type={}, path={}",
            exception.getClass().getSimpleName(),
            request.getRequestURI().replaceAll("[\\r\\n]", "")
        );
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(error(
            "INTERNAL_ERROR", "The request could not be completed.", null, request
        ));
    }

    private ApiError.FieldErrorItem fieldError(FieldError field) {
        return new ApiError.FieldErrorItem(
            field.getField(),
            field.getCode() == null ? "INVALID" : field.getCode().toUpperCase(),
            field.getDefaultMessage() == null ? "Invalid value." : field.getDefaultMessage()
        );
    }

    private ApiError error(String code, String message, List<ApiError.FieldErrorItem> fields, HttpServletRequest request) {
        String requestId = request.getHeader("X-Request-ID");
        if (requestId == null || requestId.isBlank()) requestId = UUID.randomUUID().toString();
        return new ApiError(code, message, fields, Instant.now(), request.getRequestURI(), requestId);
    }
}
