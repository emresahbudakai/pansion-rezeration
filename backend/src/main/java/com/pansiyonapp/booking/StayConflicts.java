package com.pansiyonapp.booking;

import java.sql.Array;
import java.sql.Date;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.audit.AuditLogger;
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
    static final String STAY_CHANGED = "STAY_CHANGED";
    private static final String EXCLUSION_VIOLATION = "23P01";

    private final JdbcTemplate jdbc;
    private final StayQueries queries;
    private final StayRepository stays;
    private final AuditLogger audit;
    private final Clock clock;

    public StayConflicts(JdbcTemplate jdbc, StayQueries queries, StayRepository stays, AuditLogger audit,
            Clock clock) {
        this.jdbc = jdbc;
        this.queries = queries;
        this.stays = stays;
        this.audit = audit;
        this.clock = clock;
    }

    private record Blocker(StayConflict stay, Instant optionExpiresAt) {
    }

    /**
     * Checks the wanted ranges against non-cancelled stays (except {@code ignoreStayIds}).
     * <ul>
     * <li>Any non-option blocker: 409 STAY_CONFLICT with {@code conflicts} (all blocking stays) and
     * {@code freeRooms} (rooms free over the whole wanted span, the wanted rooms excluded, with at least as many
     * beds as the largest conflicting guest count), whatever {@code overrideOptions} is.</li>
     * <li>Only option blockers and {@code overrideOptions=false}: 409 OPTION_HELD with {@code options}. An
     * expired option still holds the room until the sweeper releases it.</li>
     * <li>Only option blockers and {@code overrideOptions=true}: the options become CANCELLED /
     * OPTION_OVERRIDDEN (audited) and are flushed right away, so the caller's new stays can follow in the same
     * transaction.</li>
     * </ul>
     *
     * <p>Must run inside the writing transaction (propagation MANDATORY): call it once per transaction with all
     * wanted rooms (lock order). It first locks the wanted rooms' rows (in id order, so writers of overlapping
     * room sets cannot deadlock on each other): concurrent writes to the same room then run one after another and
     * the later one sees the earlier one's stays here. Without the lock, uncommitted overlapping inserts wait on
     * each other inside the exclusion check and Postgres aborts one as a deadlock.
     *
     * @return ids of the option stays overridden to make room
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public List<UUID> resolve(UUID pensionId, UUID userId, List<RoomRange> wanted, Set<UUID> ignoreStayIds,
            boolean overrideOptions) {
        lockRooms(pensionId, wanted.stream().map(RoomRange::roomId).collect(Collectors.toSet()));
        List<Blocker> blockers = new ArrayList<>();
        int minBeds = 1;
        for (RoomRange range : wanted) {
            List<Blocker> found = blockers(pensionId, range, ignoreStayIds);
            if (!found.isEmpty()) {
                blockers.addAll(found);
                minBeds = Math.max(minBeds, range.guestCount());
            }
        }
        if (blockers.isEmpty()) {
            return List.of();
        }
        if (blockers.stream().allMatch(b -> b.stay().status() == StayStatus.OPTION)) {
            if (!overrideOptions) {
                List<Map<String, Object>> options = blockers.stream().filter(distinctStay()).map(b -> {
                    Map<String, Object> o = new LinkedHashMap<>();
                    o.put("roomId", b.stay().roomId());
                    o.put("roomName", b.stay().roomName());
                    o.put("stayId", b.stay().stayId());
                    o.put("guestName", b.stay().guestName());
                    o.put("optionExpiresAt", b.optionExpiresAt());
                    return o;
                }).toList();
                throw new ApiException(409, "OPTION_HELD", Map.of("options", options));
            }
            return overrideOptions(pensionId, userId, blockers);
        }
        List<StayConflict> conflicts = blockers.stream().map(Blocker::stay).toList();
        LocalDate from = wanted.stream().map(RoomRange::checkIn).min(Comparator.naturalOrder()).orElseThrow();
        LocalDate to = wanted.stream().map(RoomRange::checkOut).max(Comparator.naturalOrder()).orElseThrow();
        Set<UUID> wantedRooms = wanted.stream().map(RoomRange::roomId).collect(Collectors.toSet());
        List<FreeRoom> free = queries.freeRooms(pensionId, from, to, minBeds, wantedRooms, ignoreStayIds);
        throw new ApiException(409, CODE, Map.of("conflicts", conflicts, "freeRooms", free));
    }

    private List<UUID> overrideOptions(UUID pensionId, UUID userId, List<Blocker> blockers) {
        List<UUID> ids = blockers.stream().map(b -> b.stay().stayId()).distinct().toList();
        Instant now = clock.instant();
        for (Stay stay : stays.findAllById(ids)) {
            stay.setStatus(StayStatus.CANCELLED);
            stay.setCancelReason(CancelReason.OPTION_OVERRIDDEN);
            stay.setStatusBeforeCancel(StayStatus.OPTION);
            stay.setUpdatedAt(now);
            stay.setUpdatedBy(userId);
        }
        // Flush now: Hibernate would otherwise run the caller's inserts before these updates and the exclusion
        // constraint would reject the new stays.
        // The options were read without a lock: a concurrent change to one of them gives 409 STAY_CHANGED.
        flushOrConflict(stays::flush);
        for (UUID id : ids) {
            Map<String, Object> changes = new LinkedHashMap<>();
            changes.put("status", change(StayStatus.OPTION.name(), StayStatus.CANCELLED.name()));
            changes.put("cancelReason", change(null, CancelReason.OPTION_OVERRIDDEN.name()));
            audit.record(pensionId, userId, "stay", id, "CANCEL", changes);
        }
        return ids;
    }

    private static java.util.function.Predicate<Blocker> distinctStay() {
        Set<UUID> seen = new java.util.HashSet<>();
        return b -> seen.add(b.stay().stayId());
    }

    private static Instant optionExpiresAt(OffsetDateTime value) {
        return value == null ? null : value.toInstant();
    }

    private static Map<String, Object> change(Object from, Object to) {
        Map<String, Object> change = new HashMap<>();
        change.put("from", from);
        change.put("to", to);
        return change;
    }

    /**
     * Runs {@code flush} (which must write pending stays to the database now, e.g. {@code repository.flush()}).
     * An exclusion-constraint violation (a concurrent booking won the race) becomes 409 STAY_CONFLICT with empty
     * lists; a stale stay version (a concurrent write changed the stay after it was read) becomes 409
     * STAY_CHANGED. The transaction is rolled back. Any other error propagates unchanged.
     */
    public static void flushOrConflict(Runnable flush) {
        try {
            flush.run();
        } catch (OptimisticLockingFailureException e) {
            throw new ApiException(409, STAY_CHANGED);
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

    /**
     * {@code for no key update}: serializes stay writers (and {@code RoomService.archiveRoom}) without blocking the
     * stay foreign-key checks. {@code archived_at} is read from the locked rows, so a room archived while this
     * writer waited gives 409 ROOM_ARCHIVED.
     */
    private void lockRooms(UUID pensionId, Set<UUID> roomIds) {
        boolean archived = jdbc.query(con -> {
            var ps = con.prepareStatement("select archived_at is not null from room"
                    + " where pension_id = ? and id = any (?) order by id for no key update");
            ps.setObject(1, pensionId);
            ps.setArray(2, con.createArrayOf("uuid", roomIds.toArray()));
            return ps;
        }, rs -> {
            boolean any = false;
            while (rs.next()) {
                any |= rs.getBoolean(1);
            }
            return any;
        });
        if (archived) {
            throw new ApiException(409, "ROOM_ARCHIVED");
        }
    }

    private List<Blocker> blockers(UUID pensionId, RoomRange range, Set<UUID> ignoreStayIds) {
        String sql = """
                select s.room_id, r.name, s.id, gu.name, s.check_in, s.check_out, s.status, s.option_expires_at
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
        }, (rs, i) -> new Blocker(new StayConflict(rs.getObject(1, UUID.class), rs.getString(2),
                rs.getObject(3, UUID.class), rs.getString(4), rs.getObject(5, LocalDate.class),
                rs.getObject(6, LocalDate.class), StayStatus.valueOf(rs.getString(7))),
                optionExpiresAt(rs.getObject(8, OffsetDateTime.class))));
    }
}
