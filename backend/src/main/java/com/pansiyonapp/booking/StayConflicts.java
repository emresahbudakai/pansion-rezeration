package com.pansiyonapp.booking;

import java.sql.Array;
import java.sql.Date;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.pansiyonapp.booking.BookingDtos.FreeRoom;
import com.pansiyonapp.booking.BookingDtos.RoomRange;
import com.pansiyonapp.booking.BookingDtos.StayConflict;
import com.pansiyonapp.common.ApiException;

/**
 * Double-booking guard for every write that places stays. {@link #resolve} turns a visible overlap into a
 * meaningful 409; the {@code stay_no_overlap} exclusion constraint is the final guard against races, and
 * {@link #flushOrConflict} maps its violation to the same 409.
 */
@Component
public class StayConflicts {

    static final String CODE = "STAY_CONFLICT";
    private static final String EXCLUSION_VIOLATION = "23P01";

    private final JdbcTemplate jdbc;
    private final StayQueries queries;

    public StayConflicts(JdbcTemplate jdbc, StayQueries queries) {
        this.jdbc = jdbc;
        this.queries = queries;
    }

    /**
     * Checks the wanted ranges against non-cancelled stays (except {@code ignoreStayIds}). Any blocker: 409
     * STAY_CONFLICT with {@code conflicts} (the blocking stays) and {@code freeRooms} (rooms free over the whole
     * wanted span, the wanted rooms excluded, with at least as many beds as the largest conflicting guest count).
     *
     * <p>Must run inside the writing transaction. It first locks the wanted rooms' rows (in id order, so writers
     * of overlapping room sets cannot deadlock on each other): concurrent writes to the same room then run one
     * after another and the later one sees the earlier one's stays here. Without the lock, uncommitted
     * overlapping inserts wait on each other inside the exclusion check and Postgres aborts one as a deadlock.
     *
     * @return ids of option stays overridden to make room; options still block for now, so always empty
     */
    public List<UUID> resolve(UUID pensionId, UUID userId, List<RoomRange> wanted, Set<UUID> ignoreStayIds,
            boolean overrideOptions) {
        lockRooms(pensionId, wanted.stream().map(RoomRange::roomId).collect(Collectors.toSet()));
        List<StayConflict> conflicts = new ArrayList<>();
        int minBeds = 1;
        for (RoomRange range : wanted) {
            List<StayConflict> found = blockers(pensionId, range, ignoreStayIds);
            if (!found.isEmpty()) {
                conflicts.addAll(found);
                minBeds = Math.max(minBeds, range.guestCount());
            }
        }
        if (conflicts.isEmpty()) {
            return List.of();
        }
        LocalDate from = wanted.stream().map(RoomRange::checkIn).min(Comparator.naturalOrder()).orElseThrow();
        LocalDate to = wanted.stream().map(RoomRange::checkOut).max(Comparator.naturalOrder()).orElseThrow();
        Set<UUID> wantedRooms = wanted.stream().map(RoomRange::roomId).collect(Collectors.toSet());
        List<FreeRoom> free = queries.freeRooms(pensionId, from, to, minBeds, wantedRooms, ignoreStayIds);
        throw new ApiException(409, CODE, Map.of("conflicts", conflicts, "freeRooms", free));
    }

    /**
     * Runs {@code flush} (which must write pending stays to the database now, e.g. {@code repository.flush()}).
     * An exclusion-constraint violation (a concurrent booking won the race) becomes 409 STAY_CONFLICT with empty
     * lists; the transaction is rolled back. Any other error propagates unchanged.
     */
    public static void flushOrConflict(Runnable flush) {
        try {
            flush.run();
        } catch (DataIntegrityViolationException e) {
            if (isExclusionViolation(e)) {
                throw new ApiException(409, CODE, Map.of("conflicts", List.of(), "freeRooms", List.of()));
            }
            throw e;
        }
    }

    private static boolean isExclusionViolation(Throwable e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof SQLException sql && EXCLUSION_VIOLATION.equals(sql.getSQLState())) {
                return true;
            }
        }
        return false;
    }

    /** {@code for no key update}: serializes stay writers without blocking the stay foreign-key checks. */
    private void lockRooms(UUID pensionId, Set<UUID> roomIds) {
        jdbc.query(con -> {
            var ps = con.prepareStatement(
                    "select id from room where pension_id = ? and id = any (?) order by id for no key update");
            ps.setObject(1, pensionId);
            ps.setArray(2, con.createArrayOf("uuid", roomIds.toArray()));
            return ps;
        }, rs -> {
        });
    }

    private List<StayConflict> blockers(UUID pensionId, RoomRange range, Set<UUID> ignoreStayIds) {
        String sql = """
                select s.room_id, r.name, s.id, gu.name, s.check_in, s.check_out, s.status
                  from stay s
                  join room r on r.id = s.room_id
                  join booking b on b.id = s.booking_id
                  join guest gu on gu.id = b.contact_guest_id
                 where s.pension_id = ?
                   and s.room_id = ?
                   and s.status <> 'CANCELLED'
                   and s.id <> all (?)
                   and daterange(s.check_in, s.check_out, '[)') && daterange(?::date, ?::date, '[)')
                 order by s.check_in, s.id
                """;
        return jdbc.query(con -> {
            var ps = con.prepareStatement(sql);
            Array ignore = con.createArrayOf("uuid", ignoreStayIds.toArray());
            ps.setObject(1, pensionId);
            ps.setObject(2, range.roomId());
            ps.setArray(3, ignore);
            ps.setDate(4, Date.valueOf(range.checkIn()));
            ps.setDate(5, Date.valueOf(range.checkOut()));
            return ps;
        }, (rs, i) -> new StayConflict(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, UUID.class),
                rs.getString(4), rs.getObject(5, LocalDate.class), rs.getObject(6, LocalDate.class),
                StayStatus.valueOf(rs.getString(7))));
    }
}
