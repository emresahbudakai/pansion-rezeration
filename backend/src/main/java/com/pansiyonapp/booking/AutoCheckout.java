package com.pansiyonapp.booking;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;
import com.pansiyonapp.scheduler.MinuteStep;

/**
 * Turns CHECKED_IN stays into CHECKED_OUT on their check-out day in the pension's time zone. The system is the
 * actor: the audit row has no user, and updated_at/updated_by stay as the last human change left them. The
 * version bump makes a JPA write from a stale copy fail with STAY_CHANGED.
 */
@Component
public class AutoCheckout implements MinuteStep {

    private final JdbcTemplate jdbc;
    private final AuditLogger audit;

    public AutoCheckout(JdbcTemplate jdbc, AuditLogger audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    @Override
    @Transactional // self-invocation below bypasses the proxy, so run itself must open the transaction
    public void run(Instant now) {
        checkOutDue(now);
    }

    /** @return the number of stays checked out */
    @Transactional
    public int checkOutDue(Instant now) {
        List<Map.Entry<UUID, UUID>> changed = jdbc.query("""
                update stay s
                   set status = 'CHECKED_OUT', version = s.version + 1
                  from pension p
                 where p.id = s.pension_id
                   and p.deleted_at is null
                   and s.status = 'CHECKED_IN'
                   and s.check_out <= (cast(? as timestamptz) at time zone p.timezone)::date
             returning s.id, s.pension_id
                """, (rs, i) -> Map.entry(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)),
                Timestamp.from(now));
        for (Map.Entry<UUID, UUID> stay : changed) {
            audit.record(stay.getValue(), null, "stay", stay.getKey(), "AUTO_CHECK_OUT",
                    Map.of("status", Map.of("from", StayStatus.CHECKED_IN.name(), "to", StayStatus.CHECKED_OUT.name())));
        }
        return changed.size();
    }
}
