package com.pansiyonapp.common;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * All errors are RFC 7807 ProblemDetail with a machine-readable {@code code}. Framework exceptions
 * (validation, type mismatch, 404/405/415 ...) are handled by the base class; {@link #handleExceptionInternal}
 * adds the code and drops the exception-derived detail, which may echo request values.
 */
@RestControllerAdvice
public class ApiErrors extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);

    @ExceptionHandler(ApiException.class)
    ProblemDetail handleApi(ApiException e) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatusCode.valueOf(e.getStatus()));
        pd.setProperty("code", e.getCode());
        e.getProperties().forEach(pd::setProperty);
        return pd;
    }

    /** Rare races on unique constraints. Neither message nor cause is returned or logged (may hold personal data). */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail handleDataIntegrity(DataIntegrityViolationException e) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.CONFLICT);
        pd.setProperty("code", "CONFLICT");
        return pd;
    }

    /**
     * Deadlock (40P01), serialization failure (40001), lock wait failure, or a stale optimistic write that no
     * service mapped to a more specific code: a retryable 409. Spring's translated exceptions and the raw JPA ones
     * (thrown by an EntityManager used outside a repository) alike. Nothing is returned or logged.
     */
    @ExceptionHandler({ PessimisticLockingFailureException.class, OptimisticLockingFailureException.class,
            jakarta.persistence.PessimisticLockException.class, jakarta.persistence.LockTimeoutException.class,
            jakarta.persistence.OptimisticLockException.class })
    ProblemDetail handleConcurrency(Exception e) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.CONFLICT);
        pd.setProperty("code", "CONCURRENT_UPDATE");
        return pd;
    }

    /**
     * Last resort: 500 with a code and no detail. Only the exception class and first stack frame are logged,
     * never the message (SQL errors can carry phone numbers). Base-class framework exceptions, ApiException,
     * DataIntegrityViolationException and the concurrency failures have more specific handlers and win. Security exceptions that surface
     * inside MVC are rethrown so the security filter chain answers 401/403 instead of a silent 500.
     */
    @ExceptionHandler(Exception.class)
    ProblemDetail handleUnexpected(Exception e) throws Exception {
        if (e instanceof AccessDeniedException || e instanceof AuthenticationException) {
            throw e;
        }
        StackTraceElement[] trace = e.getStackTrace();
        log.error("Unhandled exception {} at {}", e.getClass().getName(), trace.length > 0 ? trace[0] : "unknown");
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);
        pd.setProperty("code", "INTERNAL_ERROR");
        return pd;
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
            HttpStatusCode statusCode, WebRequest request) {
        ResponseEntity<Object> response = super.handleExceptionInternal(ex, body, headers, statusCode, request);
        if (response != null && response.getBody() instanceof ProblemDetail pd) {
            pd.setDetail(null);
            pd.setProperty("code", codeFor(statusCode));
        }
        return response;
    }

    private static String codeFor(HttpStatusCode status) {
        return switch (status.value()) {
            case 400 -> "VALIDATION_FAILED";
            case 404 -> "NOT_FOUND";
            case 405 -> "METHOD_NOT_ALLOWED";
            case 406 -> "NOT_ACCEPTABLE";
            case 415 -> "UNSUPPORTED_MEDIA_TYPE";
            default -> status.is5xxServerError() ? "INTERNAL_ERROR" : "REQUEST_REJECTED";
        };
    }
}
