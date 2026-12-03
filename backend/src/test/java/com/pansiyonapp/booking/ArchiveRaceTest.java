package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;

/**
 * Archive vs booking race (M1): archiving and the stay writers lock the room row, and the writers re-check
 * {@code archived_at} on the locked row, so no active stay can end up in an archived room.
 */
class ArchiveRaceTest extends ApiTestBase {

    @Autowired TransactionTemplate tx;

    /** Waits until some backend is blocked on a lock (the request under test waits for our open transaction). */
    private void awaitLockWaiter() throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
        while (System.nanoTime() < deadline) {
            Integer waiting = jdbc.queryForObject("select count(*) from pg_stat_activity"
                    + " where datname = current_database() and wait_event_type = 'Lock'", Integer.class);
            if (waiting != null && waiting > 0) {
                return;
            }
            Thread.sleep(20);
        }
        throw new AssertionError("request never waited for the room lock");
    }

    @Test
    void bookingThatWaitedForArchiveGetsRoomArchived() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        String body = CreateBookingTest.body("Ali", d.plusDays(1), d.plusDays(3),
                "[" + CreateBookingTest.room(room, 2) + "]", "");
        ExecutorService pool = Executors.newSingleThreadExecutor();
        try {
            AtomicReference<Future<MockHttpServletResponse>> booking = new AtomicReference<>();
            tx.executeWithoutResult(status -> {
                // Archive in progress (uncommitted): the booking's early archived_at check still sees an active room.
                jdbc.update("update room set archived_at = now() where id = ?", room);
                booking.set(pool.submit(() -> postJson(s.token(), CreateBookingTest.url(s), body)
                        .andReturn().getResponse()));
                try {
                    awaitLockWaiter();
                } catch (InterruptedException e) {
                    throw new IllegalStateException(e);
                }
            });
            MockHttpServletResponse res = booking.get().get(30, TimeUnit.SECONDS);
            assertEquals(409, res.getStatus());
            assertEquals("ROOM_ARCHIVED", JsonPath.read(res.getContentAsString(), "$.code"));
        } finally {
            pool.shutdownNow();
        }
        assertEquals(0, jdbc.queryForObject("select count(*) from stay where room_id = ?", Integer.class, room));
    }

    @Test
    void archiveThatWaitedForBookingSeesItsStay() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID booking = testDb().insertBooking(s.pensionId());
        ExecutorService pool = Executors.newSingleThreadExecutor();
        try {
            AtomicReference<Future<MockHttpServletResponse>> archive = new AtomicReference<>();
            tx.executeWithoutResult(status -> {
                // Booking in progress: holds the room lock like StayConflicts and has inserted its stay.
                jdbc.query("select id from room where id = ? for no key update", rs -> {
                }, room);
                testDb().insertStay(s.pensionId(), booking, room, d.plusDays(1), d.plusDays(3), "CONFIRMED", null);
                archive.set(pool.submit(() -> postJson(s.token(),
                        "/api/pensions/" + s.pensionId() + "/rooms/" + room + "/archive", "").andReturn()
                        .getResponse()));
                try {
                    awaitLockWaiter();
                } catch (InterruptedException e) {
                    throw new IllegalStateException(e);
                }
            });
            MockHttpServletResponse res = archive.get().get(30, TimeUnit.SECONDS);
            assertEquals(409, res.getStatus());
            assertEquals("ROOM_HAS_FUTURE_STAYS", JsonPath.read(res.getContentAsString(), "$.code"));
        } finally {
            pool.shutdownNow();
        }
        assertNull(jdbc.queryForObject("select archived_at from room where id = ?", java.time.OffsetDateTime.class,
                room));
    }
}
