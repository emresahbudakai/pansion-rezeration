package com.pansiyonapp.notification;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Component;

/** Content and recipients of the daily notifications. Stay filters and room order match the Today screen. */
@Component
public class NotificationQueries {

    /** One room line; {@code guest} is the booking's contact guest. */
    public record StayLine(String room, String guest, int guestCount, boolean paid) {
    }

    /** An option past its expiry that nobody has confirmed, released or overridden. */
    public record ExpiredOption(UUID pensionId, String pensionName, UUID bookingId, UUID stayId, String room,
            String guest, Instant expiresAt) {
    }

    private static final String SELECT = """
            select r.name, gu.name, s.guest_count, s.payment_received
              from stay s
              join room r on r.id = s.room_id
              join room_group g on g.id = r.group_id
              join booking b on b.id = s.booking_id
              join guest gu on gu.id = b.contact_guest_id
             where s.pension_id = ?
            """;
    private static final String ROOM_ORDER = " order by g.sort_order, r.sort_order, r.name, s.id";

    private static final RowMapper<StayLine> LINE =
            (rs, i) -> new StayLine(rs.getString(1), rs.getString(2), rs.getInt(3), rs.getBoolean(4));

    private final JdbcTemplate jdbc;

    public NotificationQueries(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Devices of members who want notifications; deleted users are skipped. */
    public List<String> recipientTokens(UUID pensionId) {
        return jdbc.queryForList("""
                select d.expo_token
                  from membership m
                  join app_user u on u.id = m.user_id
                  join device_token d on d.user_id = u.id
                 where m.pension_id = ? and m.notifications_enabled and u.deleted_at is null
                 order by d.created_at, d.id
                """, String.class, pensionId);
    }

    public List<StayLine> arrivals(UUID pensionId, LocalDate day) {
        return jdbc.query(SELECT + "   and s.check_in = ? and s.status in ('CONFIRMED', 'OPTION')" + ROOM_ORDER,
                LINE, pensionId, Date.valueOf(day));
    }

    /** Options at or past their expiry in live pensions, ordered by pension, booking, then room order. */
    public List<ExpiredOption> expiredOptions(Instant now) {
        return jdbc.query("""
                select p.id, p.name, b.id, s.id, r.name, gu.name, s.option_expires_at
                  from stay s
                  join pension p on p.id = s.pension_id
                  join room r on r.id = s.room_id
                  join room_group g on g.id = r.group_id
                  join booking b on b.id = s.booking_id
                  join guest gu on gu.id = b.contact_guest_id
                 where s.status = 'OPTION' and s.option_expires_at <= ? and p.deleted_at is null
                 order by p.id, b.id, g.sort_order, r.sort_order, r.name, s.id
                """,
                (rs, i) -> new ExpiredOption(rs.getObject(1, UUID.class), rs.getString(2),
                        rs.getObject(3, UUID.class), rs.getObject(4, UUID.class), rs.getString(5), rs.getString(6),
                        rs.getTimestamp(7).toInstant()),
                Timestamp.from(now));
    }

    public List<StayLine> departures(UUID pensionId, LocalDate day) {
        return jdbc.query(SELECT + "   and s.check_out = ? and s.status in ('CHECKED_IN', 'CONFIRMED')" + ROOM_ORDER,
                LINE, pensionId, Date.valueOf(day));
    }
}
