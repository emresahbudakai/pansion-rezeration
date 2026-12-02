package com.pansiyonapp.common;

import java.util.Map;

/** Business error rendered by {@link ApiErrors} as a ProblemDetail with a machine-readable {@code code}. */
public class ApiException extends RuntimeException {

    private final int status;
    private final String code;
    private final Map<String, Object> properties;

    public ApiException(int status, String code) {
        this(status, code, Map.of());
    }

    /** {@code properties} are copied as extra ProblemDetail properties (e.g. {@code names}, {@code stays}). */
    public ApiException(int status, String code, Map<String, Object> properties) {
        super(code);
        this.status = status;
        this.code = code;
        this.properties = Map.copyOf(properties);
    }

    public int getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public Map<String, Object> getProperties() {
        return properties;
    }
}
