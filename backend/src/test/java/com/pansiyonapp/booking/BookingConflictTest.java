package com.pansiyonapp.booking;

import static com.pansiyonapp.booking.CreateBookingTest.body;
import static com.pansiyonapp.booking.CreateBookingTest.room;
import static com.pansiyonapp.booking.CreateBookingTest.url;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.mock.web.MockHttpServletResponse;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;
import com.pansiyonapp.common.ApiException;

class BookingConflictTest extends ApiTestBase {

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    @Test
    void conflictListsBlockerAndFreeRooms() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:1", "103:2", "104:2", "105:2", "106:3");
        LocalDate d = today();
        UUID fatma = insertGuest(s, "Fatma Yılmaz", "+905551112233");
        UUID blocker = testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId(), fatma, s.ownerId()),
                r.get("105"), d.plusDays(1), d.plusDays(4), "CONFIRMED", null);
        // 104 is free but requested, so it must not be offered (excludeRoomIds); 101 has too few beds.
        String json = postJson(s.token(), url(s), body("Ali", d.plusDays(2), d.plusDays(3),
                "[" + room(r.get("104"), 1) + "," + room(r.get("105"), 2) + "]", ""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STAY_CONFLICT"))
                .andExpect(jsonPath("$.conflicts.length()").value(1))
                .andExpect(jsonPath("$.conflicts[0].guestName").value("Fatma Yılmaz"))
                .andExpect(jsonPath("$.conflicts[0].stayId").value(blocker.toString()))
                .andExpect(jsonPath("$.conflicts[0].roomId").value(r.get("105").toString()))
                .andExpect(jsonPath("$.conflicts[0].roomName").value("105"))
                .andExpect(jsonPath("$.conflicts[0].checkIn").value(d.plusDays(1).toString()))
                .andExpect(jsonPath("$.conflicts[0].checkOut").value(d.plusDays(4).toString()))
                .andExpect(jsonPath("$.conflicts[0].status").value("CONFIRMED"))
                .andExpect(jsonPath("$.freeRooms.length()").value(2))
                .andExpect(jsonPath("$.freeRooms[0].name").value("103"))
                .andExpect(jsonPath("$.freeRooms[1].name").value("106"))
                .andReturn().getResponse().getContentAsString();
        assertEquals(r.get("103").toString(), JsonPath.read(json, "$.freeRooms[0].roomId"));
    }

    @Test
    void roomOwnRangeConflictSavesNothing() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        UUID blocker = testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("102"),
                d.plusDays(1), d.plusDays(2), "CONFIRMED", null);
        // The common range (from day 3) is free in 102; only its own range (days 1-3) hits the blocker.
        postJson(s.token(), url(s), body("Ali", d.plusDays(3), d.plusDays(5), "[" + room(r.get("101"), 2) + ","
                + CreateBookingTest.room(r.get("102"), 2, d.plusDays(1), d.plusDays(3)) + "]", ""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STAY_CONFLICT"))
                .andExpect(jsonPath("$.conflicts.length()").value(1))
                .andExpect(jsonPath("$.conflicts[0].roomId").value(r.get("102").toString()))
                .andExpect(jsonPath("$.conflicts[0].stayId").value(blocker.toString()));
        assertEquals(1, count("select count(*) from booking where pension_id = ?", s.pensionId()));
        assertEquals(1, count("select count(*) from stay where pension_id = ?", s.pensionId()));
    }

    @Test
    void cancelledStayDoesNotBlock() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        testDb().insertCancelledStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("101"),
                d.plusDays(1), d.plusDays(3), "CANCELLED", "CONFIRMED");
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3), "[" + room(r.get("101"), 2) + "]", ""))
                .andExpect(status().isCreated());
    }

    @Test
    void multiRoomAllOrNothing() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("102"), d.plusDays(1),
                d.plusDays(3), "CONFIRMED", null);
        int guestsBefore = count("select count(*) from guest where pension_id = ?", s.pensionId());
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3),
                "[" + room(r.get("101"), 2) + "," + room(r.get("102"), 2) + "]", ""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STAY_CONFLICT"));
        assertEquals(0, count("select count(*) from stay where room_id = ?", r.get("101")));
        assertEquals(guestsBefore, count("select count(*) from guest where pension_id = ?", s.pensionId()));
        assertEquals(0, count("select count(*) from guest where pension_id = ? and phone_e164 = ?", s.pensionId(),
                CreateBookingTest.PHONE));
    }

    @Test
    void sameDayTurnoverAllowed() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(3), "[" + room(r.get("101"), 2) + "]", ""))
                .andExpect(status().isCreated());
        postJson(s.token(), url(s), body("Veli", d.plusDays(3), d.plusDays(5), "[" + room(r.get("101"), 2) + "]", ""))
                .andExpect(status().isCreated());
    }

    /** The final guard: an exclusion violation becomes STAY_CONFLICT, any other integrity error propagates. */
    @Test
    void flushOrConflictMapsOnlyExclusionViolation() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        UUID booking = testDb().insertBooking(s.pensionId());
        testDb().insertStay(s.pensionId(), booking, r.get("101"), d, d.plusDays(3), "CONFIRMED", null);
        ApiException e = assertThrows(
                ApiException.class, () -> StayConflicts.flushOrConflict(() -> testDb()
                        .insertStay(s.pensionId(), booking, r.get("101"), d.plusDays(1), d.plusDays(2), "CONFIRMED",
                                null)));
        assertEquals(409, e.getStatus());
        assertEquals("STAY_CONFLICT", e.getCode());
        assertEquals(Map.of("conflicts", List.of(), "freeRooms", List.of()), e.getProperties());
        assertThrows(DataIntegrityViolationException.class,
                () -> StayConflicts.flushOrConflict(() -> testDb().insertStay(s.pensionId(), booking, r.get("101"),
                        d.plusDays(5), d.plusDays(6), 0, "CONFIRMED", null)));
    }

    @Test
    void concurrentCreatesOneWins() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        int threads = 8;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<MockHttpServletResponse>> futures = new ArrayList<>();
        try {
            for (int i = 0; i < threads; i++) {
                // A distinct phone per thread: no guest-insert serialization, so the stays race on the
                // exclusion constraint itself.
                String request = body("Ali", d.plusDays(1), d.plusDays(3), "[" + room(r.get("101"), 2) + "]", "")
                        .replace("0532 123 45 67", "0532 123 45 6" + i);
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    assertTrue(go.await(10, TimeUnit.SECONDS), "start signal timed out");
                    return postJson(s.token(), url(s), request).andReturn().getResponse();
                }));
            }
            assertTrue(ready.await(10, TimeUnit.SECONDS), "threads not ready");
            go.countDown();
            int created = 0;
            int conflicts = 0;
            for (Future<MockHttpServletResponse> f : futures) {
                MockHttpServletResponse res = f.get(60, TimeUnit.SECONDS);
                String content = res.getContentAsString();
                if (res.getStatus() == 201) {
                    created++;
                } else {
                    assertEquals(409, res.getStatus(), content);
                    assertEquals("STAY_CONFLICT", JsonPath.read(content, "$.code"), content);
                    conflicts++;
                }
            }
            assertEquals(1, created);
            assertEquals(threads - 1, conflicts);
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, count("select count(*) from stay where room_id = ?", r.get("101")));
        assertEquals(1, count("select count(*) from booking where pension_id = ?", s.pensionId()));
        // Losers roll back entirely, so only the winner's guest remains.
        assertEquals(1, count("select count(*) from guest where pension_id = ?", s.pensionId()));
    }
}
