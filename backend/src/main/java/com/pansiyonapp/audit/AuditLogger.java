package com.pansiyonapp.audit;

import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes the change history. MANDATORY propagation: the audit row must commit or roll back together
 * with the change it describes, so calling it outside a transaction is a programming error (it throws).
 */
@Component
public class AuditLogger {

    static final String REDACTED = "<redacted>";
    private static final Set<String> PERSONAL_FIELDS = Set.of("name", "phone");

    private final AuditLogRepository repository;
    private final Clock clock;

    public AuditLogger(AuditLogRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    /**
     * @param changes field name to {@code {from, to}}; may be null. Personal data is never stored:
     *                for entityType "guest" every field, and for any entity the fields "name" and
     *                "phone", get {@code "<redacted>"} for both from and to.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(UUID pensionId, UUID userId, String entityType, UUID entityId, String action,
            Map<String, Object> changes) {
        repository.save(new AuditLog(pensionId, userId, entityType, entityId, action,
                redact(entityType, changes), clock.instant()));
    }

    private static Map<String, Object> redact(String entityType, Map<String, Object> changes) {
        if (changes == null) {
            return null;
        }
        boolean guest = "guest".equals(entityType);
        Map<String, Object> out = new LinkedHashMap<>();
        changes.forEach((field, value) -> {
            if (guest || PERSONAL_FIELDS.contains(field)) {
                Map<String, Object> redacted = new LinkedHashMap<>();
                redacted.put("from", REDACTED);
                redacted.put("to", REDACTED);
                out.put(field, redacted);
            } else {
                out.put(field, value);
            }
        });
        return out;
    }
}
