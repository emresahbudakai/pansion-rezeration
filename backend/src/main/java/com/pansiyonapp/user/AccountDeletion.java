package com.pansiyonapp.user;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;
import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.scheduler.MinuteStep;

/**
 * Account deletion. Someone who owns no pension is erased at once. An owner's account and pensions are held for
 * 30 days ({@code deleted_at} + {@code purge_after}): nobody can use them, signing in offers to restore them, and
 * the minute job purges them when the time is up.
 *
 * <p>Erasing keeps the app_user row without any personal data, because bookings and audit rows of pensions that
 * live on refer to it. The user row is always locked first, so a restore and the purge cannot interleave.
 */
@Service
public class AccountDeletion implements MinuteStep {

    static final Duration HOLD = Duration.ofDays(30);
    static final String ERASED_NAME = "Silinmiş kullanıcı";

    /** Children before parents (foreign keys do not cascade from pension). */
    private static final List<String> PENSION_TABLES = List.of("notification_log", "audit_log", "stay", "booking",
            "guest", "room", "room_group", "invite_code", "membership");

    private final JdbcTemplate jdbc;
    private final AuditLogger audit;
    private final Clock clock;

    public AccountDeletion(JdbcTemplate jdbc, AuditLogger audit, Clock clock) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.clock = clock;
    }

    /** {@code purgeAfter}: when the data is destroyed; {@code names}: the pensions that go with the account. */
    public record Pending(Instant purgeAfter, List<String> names) {
    }

    /**
     * @param confirmedPensionIds the owned pensions the user was told about; when they are not exactly the ones
     *                            owned now, nothing is deleted: 409 OWNED_PENSIONS_CHANGED
     */
    @Transactional
    public void request(UUID userId, Set<UUID> confirmedPensionIds) {
        List<UUID> active = jdbc.queryForList(
                "select id from app_user where id = ? and deleted_at is null for update", UUID.class, userId);
        if (active.isEmpty()) {
            throw new ApiException(401, "UNAUTHENTICATED");
        }
        List<UUID> owned = ownedPensions(userId);
        if (!new HashSet<>(owned).equals(confirmedPensionIds)) {
            throw new ApiException(409, "OWNED_PENSIONS_CHANGED");
        }
        Instant now = clock.instant();
        if (owned.isEmpty()) {
            erase(userId, now);
            return;
        }
        Timestamp deletedAt = Timestamp.from(now);
        Timestamp purgeAfter = Timestamp.from(now.plus(HOLD));
        jdbc.update("update app_user set deleted_at = ?, purge_after = ? where id = ?", deletedAt, purgeAfter, userId);
        owned.forEach(id -> jdbc.update("update pension set deleted_at = ?, purge_after = ? where id = ?",
                deletedAt, purgeAfter, id));
        jdbc.update("delete from refresh_token where user_id = ?", userId);
        jdbc.update("delete from device_token where user_id = ?", userId);
    }

    @Transactional(readOnly = true)
    public Pending pending(UUID userId) {
        Timestamp purgeAfter = jdbc.queryForObject("select purge_after from app_user where id = ?", Timestamp.class, userId);
        List<String> names = jdbc.queryForList("""
                select p.name from pension p join membership m on m.pension_id = p.id
                 where m.user_id = ? and m.role = 'OWNER' order by m.created_at, m.id
                """, String.class, userId);
        return new Pending(purgeAfter.toInstant(), names);
    }

    /** Undoes {@link #request} for an owner still inside the 30 days; does nothing for an active account. */
    @Transactional
    public void restore(UUID userId) {
        int held = jdbc.update(
                "update app_user set deleted_at = null, purge_after = null where id = ? and purge_after is not null", userId);
        if (held > 0) {
            ownedPensions(userId).forEach(
                    id -> jdbc.update("update pension set deleted_at = null, purge_after = null where id = ?", id));
        }
    }

    /** Purges the accounts whose 30 days are over, with everything in their pensions. */
    @Override
    @Transactional
    public void run(Instant now) {
        List<UUID> due = jdbc.queryForList(
                "select id from app_user where purge_after <= ? for update", UUID.class, Timestamp.from(now));
        for (UUID userId : due) {
            for (UUID pensionId : ownedPensions(userId)) {
                PENSION_TABLES.forEach(table -> jdbc.update("delete from " + table + " where pension_id = ?", pensionId));
                jdbc.update("delete from pension where id = ?", pensionId);
            }
            erase(userId, now);
        }
    }

    private List<UUID> ownedPensions(UUID userId) {
        return jdbc.queryForList("select pension_id from membership where user_id = ? and role = 'OWNER'", UUID.class, userId);
    }

    private void erase(UUID userId, Instant now) {
        List<Map.Entry<UUID, UUID>> left = jdbc.query(
                "delete from membership where user_id = ? returning id, pension_id",
                (rs, i) -> Map.entry(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)), userId);
        left.forEach(m -> audit.record(m.getValue(), userId, "membership", m.getKey(), "LEAVE", null));
        for (String table : List.of("auth_identity", "refresh_token", "device_token", "invite_attempt")) {
            jdbc.update("delete from " + table + " where user_id = ?", userId);
        }
        jdbc.update("update invite_code set name = null where used_by = ?", userId);
        jdbc.update("update app_user set name = ?, email = null, deleted_at = ?, purge_after = null where id = ?",
                ERASED_NAME, Timestamp.from(now), userId);
    }
}
