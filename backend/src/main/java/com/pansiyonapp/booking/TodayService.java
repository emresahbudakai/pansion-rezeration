package com.pansiyonapp.booking;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.booking.BookingDtos.Today;
import com.pansiyonapp.booking.BookingDtos.TodayAttention;
import com.pansiyonapp.booking.BookingDtos.TodayItem;
import com.pansiyonapp.pension.PensionTime;

/** Data for the Today screen. Rooms are listed in room order; archived rooms' stays are included. */
@Service
public class TodayService {

    private static final String SELECT = """
            select s.id, s.booking_id, s.room_id, r.name, gu.name, gu.phone_e164, s.guest_count,
                   s.check_in, s.check_out, s.status, s.payment_received, s.option_expires_at
              from stay s
              join room r on r.id = s.room_id
              join room_group g on g.id = r.group_id
              join booking b on b.id = s.booking_id
              join guest gu on gu.id = b.contact_guest_id
             where s.pension_id = ?
            """;
    private static final String ROOM_ORDER = " g.sort_order, r.sort_order, r.name, s.id";

    private static final RowMapper<TodayItem> ITEM = (rs, i) -> {
        LocalDate in = rs.getObject(8, LocalDate.class);
        LocalDate out = rs.getObject(9, LocalDate.class);
        Timestamp expiry = rs.getTimestamp(12);
        return new TodayItem(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                rs.getString(4), rs.getString(5), rs.getString(6), rs.getInt(7), in, out,
                (int) ChronoUnit.DAYS.between(in, out), StayStatus.valueOf(rs.getString(10)), rs.getBoolean(11),
                expiry == null ? null : expiry.toInstant());
    };

    private final JdbcTemplate jdbc;
    private final PensionTime pensionTime;
    private final Clock clock;

    public TodayService(JdbcTemplate jdbc, PensionTime pensionTime, Clock clock) {
        this.jdbc = jdbc;
        this.pensionTime = pensionTime;
        this.clock = clock;
    }

    /**
     * One read-only transaction: the four lists come from the same snapshot. PostgreSQL's default READ COMMITTED
     * takes a new snapshot per statement, so REPEATABLE READ; a read-only transaction never hits a serialization
     * failure there.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Today today(UUID pensionId) {
        LocalDate today = pensionTime.today(pensionId);
        Date t = Date.valueOf(today);
        List<TodayItem> arrivals = jdbc.query(SELECT + """
                   and s.check_in = ? and s.status in ('CONFIRMED', 'OPTION')
                 order by""" + ROOM_ORDER, ITEM, pensionId, t);
        List<TodayItem> departures = jdbc.query(SELECT + """
                   and s.check_out = ? and s.status in ('CHECKED_IN', 'CONFIRMED')
                 order by s.payment_received,""" + ROOM_ORDER, ITEM, pensionId, Date.valueOf(today.plusDays(1)));
        List<TodayItem> overdue = jdbc.query(SELECT + """
                   and s.check_in < ? and s.status = 'CONFIRMED'
                 order by s.check_in,""" + ROOM_ORDER, ITEM, pensionId, t);
        List<TodayItem> expired = jdbc.query(SELECT + """
                   and s.status = 'OPTION' and s.option_expires_at <= ?
                 order by s.option_expires_at,""" + ROOM_ORDER, ITEM, pensionId, Timestamp.from(clock.instant()));
        return new Today(today, arrivals, departures, new TodayAttention(overdue, expired));
    }
}
