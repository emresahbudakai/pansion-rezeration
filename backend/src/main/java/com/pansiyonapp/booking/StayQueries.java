package com.pansiyonapp.booking;

import java.sql.Array;
import java.sql.Date;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.pansiyonapp.booking.BookingDtos.FreeRoom;
import com.pansiyonapp.booking.BookingDtos.LastChange;
import com.pansiyonapp.booking.BookingDtos.OccupancyStay;
import com.pansiyonapp.booking.BookingDtos.SiblingStay;
import com.pansiyonapp.booking.BookingDtos.StayGuest;

/**
 * Read queries over stays (JdbcTemplate). Overlap tests always pair {@code status <> 'CANCELLED'} with
 * {@code daterange(check_in, check_out, '[)') && daterange(...)} so they match the exclusion constraint's
 * partial gist expression.
 */
@Component
public class StayQueries {

    private final JdbcTemplate jdbc;

    public StayQueries(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Active rooms with at least {@code minBeds} beds and no non-cancelled stay (options included) overlapping
     * {@code [checkIn, checkOut)}, ignoring {@code ignoreStayIds}. Best fit first: fewest beds, then group order,
     * room order, name.
     */
    public List<FreeRoom> freeRooms(UUID pensionId, LocalDate checkIn, LocalDate checkOut, int minBeds,
            Set<UUID> excludeRoomIds, Set<UUID> ignoreStayIds) {
        String sql = """
                select r.id, r.name, r.bed_count, r.group_id
                  from room r
                  join room_group g on g.id = r.group_id
                 where r.pension_id = ?
                   and r.archived_at is null
                   and r.bed_count >= ?
                   and r.id <> all (?)
                   and not exists (
                         select 1 from stay s
                          where s.room_id = r.id
                            and s.status <> 'CANCELLED'
                            and s.id <> all (?)
                            and daterange(s.check_in, s.check_out, '[)') && daterange(?::date, ?::date, '[)'))
                 order by r.bed_count, g.sort_order, r.sort_order, r.name
                """;
        return jdbc.query(con -> {
            var ps = con.prepareStatement(sql);
            Array excludeRooms = con.createArrayOf("uuid", excludeRoomIds.toArray());
            Array ignoreStays = con.createArrayOf("uuid", ignoreStayIds.toArray());
            ps.setObject(1, pensionId);
            ps.setInt(2, minBeds);
            ps.setArray(3, excludeRooms);
            ps.setArray(4, ignoreStays);
            ps.setDate(5, Date.valueOf(checkIn));
            ps.setDate(6, Date.valueOf(checkOut));
            return ps;
        }, (rs, i) -> new FreeRoom(rs.getObject(1, UUID.class), rs.getString(2), rs.getInt(3),
                rs.getObject(4, UUID.class)));
    }

    /** Active rooms whose non-cancelled stays overlapping {@code [checkIn, checkOut)} are all options (at least one). */
    public List<UUID> optionOnlyRooms(UUID pensionId, LocalDate checkIn, LocalDate checkOut) {
        return jdbc.queryForList("""
                select r.id
                  from room r
                  join stay s on s.room_id = r.id
                 where r.pension_id = ?
                   and r.archived_at is null
                   and s.status <> 'CANCELLED'
                   and daterange(s.check_in, s.check_out, '[)') && daterange(?::date, ?::date, '[)')
                 group by r.id
                having bool_and(s.status = 'OPTION')
                """, UUID.class, pensionId, Date.valueOf(checkIn), Date.valueOf(checkOut));
    }

    /** Non-cancelled stays of active rooms overlapping {@code [from, to)}, with the contact guest's name. */
    public List<OccupancyStay> occupancy(UUID pensionId, LocalDate from, LocalDate to) {
        return jdbc.query("""
                select s.id, s.booking_id, s.room_id, s.check_in, s.check_out, s.status, gu.name,
                       s.guest_count, s.payment_received, s.option_expires_at
                  from stay s
                  join room r on r.id = s.room_id
                  join booking b on b.id = s.booking_id
                  join guest gu on gu.id = b.contact_guest_id
                 where s.pension_id = ?
                   and r.archived_at is null
                   and s.status <> 'CANCELLED'
                   and daterange(s.check_in, s.check_out, '[)') && daterange(?::date, ?::date, '[)')
                 order by s.check_in, r.sort_order, s.id
                """, (rs, i) -> new OccupancyStay(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                rs.getObject(3, UUID.class), rs.getObject(4, LocalDate.class), rs.getObject(5, LocalDate.class),
                StayStatus.valueOf(rs.getString(6)), rs.getString(7), rs.getInt(8), rs.getBoolean(9),
                rs.getTimestamp(10) == null ? null : rs.getTimestamp(10).toInstant()),
                pensionId, Date.valueOf(from), Date.valueOf(to));
    }

    public String roomName(UUID roomId) {
        return jdbc.queryForObject("select name from room where id = ?", String.class, roomId);
    }

    /** The booking's contact guest, or null if the booking is gone. */
    public StayGuest guestOfBooking(UUID bookingId) {
        return jdbc.query("""
                select g.id, g.name, g.phone_e164, g.note
                  from booking b join guest g on g.id = b.contact_guest_id
                 where b.id = ?
                """, rs -> rs.next() ? new StayGuest(rs.getObject(1, UUID.class), rs.getString(2),
                rs.getString(3), rs.getString(4)) : null, bookingId);
    }

    /** Other stays of the booking (cancelled included), in date, room order. */
    public List<SiblingStay> siblings(UUID bookingId, UUID stayId) {
        return jdbc.query("""
                select s.id, s.room_id, r.name, s.check_in, s.check_out, s.guest_count, s.status
                  from stay s join room r on r.id = s.room_id
                 where s.booking_id = ? and s.id <> ?
                 order by s.check_in, r.sort_order, s.id
                """, (rs, i) -> new SiblingStay(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
                rs.getString(3), rs.getObject(4, LocalDate.class), rs.getObject(5, LocalDate.class), rs.getInt(6),
                StayStatus.valueOf(rs.getString(7))), bookingId, stayId);
    }

    /** Latest audit entry of the stay with its author's name; id breaks timestamp ties deterministically. */
    public LastChange lastChange(UUID stayId) {
        return jdbc.query("""
                select u.name, a.created_at
                  from audit_log a join app_user u on u.id = a.user_id
                 where a.entity_type = 'stay' and a.entity_id = ?
                 order by a.created_at desc, a.id desc
                 limit 1
                """, rs -> rs.next() ? new LastChange(rs.getString(1), rs.getTimestamp(2).toInstant()) : null,
                stayId);
    }
}
