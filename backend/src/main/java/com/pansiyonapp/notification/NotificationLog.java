package com.pansiyonapp.notification;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Remembers which notification was already handled, so each one is sent at most once. */
@Component
public class NotificationLog {

    private final JdbcTemplate jdbc;

    public NotificationLog(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** @return true when this call recorded the notification, false when it was already recorded */
    public boolean claim(UUID pensionId, String kind, String refKey, Instant now) {
        Timestamp at = Timestamp.from(now);
        return jdbc.update("""
                insert into notification_log (pension_id, kind, ref_key, sent_at, created_at)
                values (?, ?, ?, ?, ?)
                on conflict (pension_id, kind, ref_key) do nothing
                """, pensionId, kind, refKey, at, at) == 1;
    }

    /** Forgets the given kinds for that day, so they can be claimed (and sent) again. */
    public void release(UUID pensionId, List<String> kinds, String refKey) {
        jdbc.update("delete from notification_log where pension_id = ? and kind = any(?) and ref_key = ?",
                pensionId, kinds.toArray(String[]::new), refKey);
    }
}
