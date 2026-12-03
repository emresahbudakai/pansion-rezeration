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
    /** Entity type to the fields whose values may be stored; everything else is redacted. */
    private static final Map<String, Set<String>> ALLOWED = Map.of(
            "pension", Set.of("name", "countryCode", "timezone", "locationUrl", "morningTime", "eveningTime",
                    "depositTracking"),
            "room_group", Set.of("name", "sortOrder"),
            "room", Set.of("name", "beds", "groupId", "sortOrder", "archivedAt"),
            "membership", Set.of("role", "notificationsEnabled"),
            "booking", Set.of("contactGuestId"),
            "stay", Set.of("roomId", "checkIn", "checkOut", "guestCount", "status", "cancelReason",
                    "optionExpiresAt", "paymentReceived", "depositReceived", "depositAmountMinor"),
            "guest", Set.of("mergedGuestId"));

    private final AuditLogRepository repository;
    private final Clock clock;

    public AuditLogger(AuditLogRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    /**
     * @param userId  acting user; {@code null} means the system (e.g. auto check-out)
     * @param changes field name to {@code {from, to}}; may be null. Allowlist: only fields listed in
     *                {@link #ALLOWED} for the entity type keep their values; every other field (and every
     *                field of an unlisted entity type) gets {@code "<redacted>"} for both from and to.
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
        Set<String> allowed = ALLOWED.getOrDefault(entityType, Set.of());
        Map<String, Object> out = new LinkedHashMap<>();
        changes.forEach((field, value) -> {
            if (!allowed.contains(field)) {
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
