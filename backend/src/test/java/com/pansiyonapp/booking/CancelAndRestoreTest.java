package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;

class CancelAndRestoreTest extends ApiTestBase {

    private String stays(Setup s) {
        return "/api/pensions/" + s.pensionId() + "/stays";
    }

    private static String cancelBody(String reason, String scope) {
        return "{\"reason\":\"" + reason + "\",\"scope\":\"" + scope + "\"}";
    }

    private static String restoreBody(UUID... ids) {
        return "{\"stayIds\":[" + String.join(",", java.util.Arrays.stream(ids).map(i -> "\"" + i + "\"").toList())
                + "]}";
    }

    /** Creates a booking through the API; returns the stay ids in room order. */
    private List<UUID> book(Setup s, LocalDate in, LocalDate out, String extra, UUID... rooms) throws Exception {
        String roomsJson = "[" + String.join(",",
                java.util.Arrays.stream(rooms).map(r -> CreateBookingTest.room(r, 2)).toList()) + "]";
        String json = postJson(s.token(), CreateBookingTest.url(s),
                CreateBookingTest.body("Ali", in, out, roomsJson, extra))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        int n = JsonPath.<List<?>>read(json, "$.stays").size();
        return java.util.stream.IntStream.range(0, n)
                .mapToObj(i -> UUID.fromString(JsonPath.read(json, "$.stays[" + i + "].id"))).toList();
    }

    private String statusOf(UUID id) {
        return jdbc.queryForObject("select status from stay where id = ?", String.class, id);
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    @Test
    void cancelFreesRoom() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d.plusDays(1), d.plusDays(3), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("CANCELLED", "STAY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cancelledStayIds.length()").value(1))
                .andExpect(jsonPath("$.cancelledStayIds[0]").value(id.toString()));
        assertEquals("CONFIRMED", jdbc.queryForObject(
                "select status_before_cancel from stay where id = ?", String.class, id));
        assertEquals("CANCELLED", jdbc.queryForObject(
                "select cancel_reason from stay where id = ?", String.class, id));
        assertEquals(1, count("select count(*) from audit_log where entity_id = ? and action = 'CANCEL'", id));
        getJson(s.token(), "/api/pensions/" + s.pensionId() + "/availability?checkIn=" + d.plusDays(1)
                + "&checkOut=" + d.plusDays(3) + "&guests=2")
                .andExpect(jsonPath("$.rooms.length()").value(1));
        getJson(s.token(), "/api/pensions/" + s.pensionId() + "/occupancy?from=" + d + "&days=7")
                .andExpect(jsonPath("$.stays.length()").value(0));
    }

    @Test
    void cancelWholeBooking() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2", "103:2");
        LocalDate d = today();
        List<UUID> ids = book(s, d.plusDays(1), d.plusDays(3), "", r.get("101"), r.get("102"), r.get("103"));
        postJson(s.token(), stays(s) + "/" + ids.get(1) + "/cancel", cancelBody("CANCELLED", "BOOKING"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cancelledStayIds.length()").value(3));
        ids.forEach(id -> assertEquals("CANCELLED", statusOf(id)));
    }

    @Test
    void cancelOnlyThisRoom() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2", "103:2");
        LocalDate d = today();
        List<UUID> ids = book(s, d.plusDays(1), d.plusDays(3), "", r.get("101"), r.get("102"), r.get("103"));
        postJson(s.token(), stays(s) + "/" + ids.get(0) + "/cancel", cancelBody("CANCELLED", "STAY"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.cancelledStayIds.length()").value(1));
        assertEquals("CANCELLED", statusOf(ids.get(0)));
        assertEquals("CONFIRMED", statusOf(ids.get(1)));
        assertEquals("CONFIRMED", statusOf(ids.get(2)));
    }

    @Test
    void noShowOnlyFromConfirmed() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d, d.plusDays(2), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/check-in", "{}").andExpect(status().isOk());
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("NO_SHOW", "STAY"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
        assertEquals("CHECKED_IN", statusOf(id));
    }

    @Test
    void noShowFromConfirmedWorks() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d, d.plusDays(2), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("NO_SHOW", "STAY"))
                .andExpect(status().isOk());
        assertEquals("NO_SHOW", jdbc.queryForObject(
                "select cancel_reason from stay where id = ?", String.class, id));
    }

    @Test
    void releaseOnlyOptions() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d.plusDays(1), d.plusDays(2), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("OPTION_RELEASED", "STAY"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
        assertEquals("CONFIRMED", statusOf(id));
    }

    @Test
    void bookingScopeAllOrNothing() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        UUID booking = testDb().insertBooking(s.pensionId());
        UUID opt = testDb().insertStay(s.pensionId(), booking, r.get("101"), d.plusDays(1), d.plusDays(2),
                "OPTION", Instant.now().plus(1, ChronoUnit.DAYS));
        UUID conf = testDb().insertStay(s.pensionId(), booking, r.get("102"), d.plusDays(1), d.plusDays(2),
                "CONFIRMED", null);
        postJson(s.token(), stays(s) + "/" + opt + "/cancel", cancelBody("OPTION_RELEASED", "BOOKING"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
        assertEquals("OPTION", statusOf(opt));
        assertEquals("CONFIRMED", statusOf(conf));
        assertEquals(0, count("select count(*) from audit_log where action = 'CANCEL' and pension_id = ?",
                s.pensionId()));
    }

    @Test
    void cancelAlreadyCancelledIsConflict() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d.plusDays(1), d.plusDays(2), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("CANCELLED", "STAY")).andExpect(status().isOk());
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("CANCELLED", "STAY"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STAY_CANCELLED"));
    }

    @Test
    void overriddenReasonRejectedFromClient() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d.plusDays(1), d.plusDays(2), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("OPTION_OVERRIDDEN", "STAY"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        postJson(s.token(), stays(s) + "/" + id + "/cancel", "{\"scope\":\"STAY\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        assertEquals("CONFIRMED", statusOf(id));
    }

    @Test
    void cancelNeedsEditorAndOwnPension() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID room = rooms(a, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(a, d.plusDays(1), d.plusDays(2), "", room).get(0);
        postJson(memberToken(a.pensionId(), "VIEWER"), stays(a) + "/" + id + "/cancel",
                cancelBody("CANCELLED", "STAY")).andExpect(status().isForbidden());
        postJson(b.token(), stays(b) + "/" + id + "/cancel", cancelBody("CANCELLED", "STAY"))
                .andExpect(status().isNotFound());
        assertEquals("CONFIRMED", statusOf(id));
    }

    @Test
    void restoreBringsBackPreviousStatus() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d, d.plusDays(2), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/check-in", "{}").andExpect(status().isOk());
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("CANCELLED", "STAY")).andExpect(status().isOk());
        postJson(s.token(), stays(s) + "/restore", restoreBody(id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id.toString()))
                .andExpect(jsonPath("$[0].status").value("CHECKED_IN"))
                .andExpect(jsonPath("$[0].cancelReason").isEmpty());
        assertEquals(0, count("select count(*) from stay where id = ? and (cancel_reason is not null "
                + "or status_before_cancel is not null)", id));
        assertEquals(1, count("select count(*) from audit_log where entity_id = ? and action = 'RESTORE'", id));
    }

    @Test
    void restoreOptionKeepsItAsOption() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d.plusDays(1), d.plusDays(2), "\"option\":true", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("OPTION_RELEASED", "STAY"))
                .andExpect(status().isOk());
        postJson(s.token(), stays(s) + "/restore", restoreBody(id))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("OPTION"));
    }

    @Test
    void restoreWholeBookingInOneCall() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        List<UUID> ids = book(s, d.plusDays(1), d.plusDays(3), "", r.get("101"), r.get("102"));
        postJson(s.token(), stays(s) + "/" + ids.get(0) + "/cancel", cancelBody("CANCELLED", "BOOKING"))
                .andExpect(status().isOk());
        postJson(s.token(), stays(s) + "/restore", restoreBody(ids.get(1), ids.get(0)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(ids.get(1).toString()));
        ids.forEach(id -> assertEquals("CONFIRMED", statusOf(id)));
    }

    @Test
    void restoreFailsWhenRoomTaken() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d.plusDays(1), d.plusDays(3), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("CANCELLED", "STAY")).andExpect(status().isOk());
        book(s, d.plusDays(2), d.plusDays(4), "", room);
        postJson(s.token(), stays(s) + "/restore", restoreBody(id))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STAY_CONFLICT"));
        assertEquals("CANCELLED", statusOf(id));
    }

    @Test
    void restoreFailsWhenRoomHeldByOption() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d.plusDays(1), d.plusDays(3), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("CANCELLED", "STAY")).andExpect(status().isOk());
        book(s, d.plusDays(1), d.plusDays(3), "\"option\":true", room);
        postJson(s.token(), stays(s) + "/restore", restoreBody(id))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("OPTION_HELD"));
        assertEquals("CANCELLED", statusOf(id));
    }

    @Test
    void restoreIsAllOrNothingOnConflict() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        List<UUID> ids = book(s, d.plusDays(1), d.plusDays(3), "", r.get("101"), r.get("102"));
        postJson(s.token(), stays(s) + "/" + ids.get(0) + "/cancel", cancelBody("CANCELLED", "BOOKING"))
                .andExpect(status().isOk());
        book(s, d.plusDays(1), d.plusDays(3), "", r.get("102"));
        postJson(s.token(), stays(s) + "/restore", restoreBody(ids.get(0), ids.get(1)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STAY_CONFLICT"));
        assertEquals("CANCELLED", statusOf(ids.get(0)));
        assertEquals("CANCELLED", statusOf(ids.get(1)));
    }

    @Test
    void restoringTwoOverlappingCancelledStaysConflicts() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID first = book(s, d.plusDays(1), d.plusDays(3), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + first + "/cancel", cancelBody("CANCELLED", "STAY"))
                .andExpect(status().isOk());
        UUID second = book(s, d.plusDays(2), d.plusDays(4), "", room).get(0);
        postJson(s.token(), stays(s) + "/" + second + "/cancel", cancelBody("CANCELLED", "STAY"))
                .andExpect(status().isOk());
        postJson(s.token(), stays(s) + "/restore", restoreBody(first, second))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STAY_CONFLICT"));
        assertEquals("CANCELLED", statusOf(first));
        assertEquals("CANCELLED", statusOf(second));
    }

    @Test
    void overriddenOptionNotRestorable() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID opt = book(s, d.plusDays(1), d.plusDays(3), "\"option\":true", room).get(0);
        book(s, d.plusDays(1), d.plusDays(3), "\"overrideOptions\":true", room);
        postJson(s.token(), stays(s) + "/restore", restoreBody(opt))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("NOT_RESTORABLE"));
        assertEquals("CANCELLED", statusOf(opt));
        assertEquals("OPTION_OVERRIDDEN", jdbc.queryForObject(
                "select cancel_reason from stay where id = ?", String.class, opt));
    }

    @Test
    void restoreIntoArchivedRoomRejected() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        List<UUID> ids = book(s, d.plusDays(1), d.plusDays(3), "", r.get("101"), r.get("102"));
        postJson(s.token(), stays(s) + "/" + ids.get(0) + "/cancel", cancelBody("CANCELLED", "BOOKING"))
                .andExpect(status().isOk());
        jdbc.update("update room set archived_at = now() where id = ?", r.get("102"));
        postJson(s.token(), stays(s) + "/restore", restoreBody(ids.get(0), ids.get(1)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ROOM_ARCHIVED"));
        assertEquals("CANCELLED", statusOf(ids.get(0)));
        assertEquals("CANCELLED", statusOf(ids.get(1)));
    }

    @Test
    void concurrentCancelsOneWins() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d.plusDays(1), d.plusDays(3), "", room).get(0);
        int threads = 4;
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(threads);
        java.util.concurrent.CountDownLatch ready = new java.util.concurrent.CountDownLatch(threads);
        java.util.concurrent.CountDownLatch go = new java.util.concurrent.CountDownLatch(1);
        List<java.util.concurrent.Future<Integer>> futures = new java.util.ArrayList<>();
        try {
            for (int i = 0; i < threads; i++) {
                String reason = i % 2 == 0 ? "CANCELLED" : "NO_SHOW";
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    go.await(10, java.util.concurrent.TimeUnit.SECONDS);
                    var res = postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody(reason, "STAY"))
                            .andReturn().getResponse();
                    if (res.getStatus() == 409) {
                        assertEquals("STAY_CANCELLED", JsonPath.read(res.getContentAsString(), "$.code"));
                    }
                    return res.getStatus();
                }));
            }
            ready.await(10, java.util.concurrent.TimeUnit.SECONDS);
            go.countDown();
            int ok = 0;
            int conflict = 0;
            for (var f : futures) {
                int st = f.get(60, java.util.concurrent.TimeUnit.SECONDS);
                if (st == 200) {
                    ok++;
                } else {
                    assertEquals(409, st);
                    conflict++;
                }
            }
            assertEquals(1, ok);
            assertEquals(threads - 1, conflict);
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, count("select count(*) from audit_log where entity_id = ? and action = 'CANCEL'", id));
    }

    @Test
    void restoreNonCancelledNotRestorable() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, d.plusDays(1), d.plusDays(3), "", room).get(0);
        postJson(s.token(), stays(s) + "/restore", restoreBody(id))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("NOT_RESTORABLE"));
    }

    @Test
    void restoreWithOtherPensionsStayIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID ra = rooms(a, "101:2").get("101");
        UUID rb = rooms(b, "201:2").get("201");
        LocalDate d = today();
        UUID mine = book(a, d.plusDays(1), d.plusDays(2), "", ra).get(0);
        UUID theirs = book(b, d.plusDays(1), d.plusDays(2), "", rb).get(0);
        postJson(a.token(), stays(a) + "/" + mine + "/cancel", cancelBody("CANCELLED", "STAY")).andExpect(status().isOk());
        postJson(b.token(), stays(b) + "/" + theirs + "/cancel", cancelBody("CANCELLED", "STAY")).andExpect(status().isOk());
        postJson(a.token(), stays(a) + "/restore", restoreBody(mine, theirs))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
        assertEquals("CANCELLED", statusOf(mine));
        assertEquals("CANCELLED", statusOf(theirs));
        postJson(a.token(), stays(a) + "/restore", restoreBody(mine, UUID.randomUUID()))
                .andExpect(status().isNotFound());
    }

    @Test
    void restoreValidatesSizeAndRole() throws Exception {
        Setup s = newPension();
        postJson(s.token(), stays(s) + "/restore", "{\"stayIds\":[]}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        String thirtyOne = String.join(",", java.util.stream.IntStream.range(0, 31)
                .mapToObj(i -> "\"" + UUID.randomUUID() + "\"").toList());
        postJson(s.token(), stays(s) + "/restore", "{\"stayIds\":[" + thirtyOne + "]}")
                .andExpect(status().isBadRequest());
        postJson(memberToken(s.pensionId(), "VIEWER"), stays(s) + "/restore", restoreBody(UUID.randomUUID()))
                .andExpect(status().isForbidden());
    }

    @Test
    void cancelledStayStaysInGuestHistory() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        String json = postJson(s.token(), CreateBookingTest.url(s), CreateBookingTest.body("Ali",
                d.plusDays(1), d.plusDays(2), "[" + CreateBookingTest.room(room, 2) + "]", ""))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(JsonPath.read(json, "$.stays[0].id"));
        String guestId = JsonPath.read(json, "$.guestId");
        postJson(s.token(), stays(s) + "/" + id + "/cancel", cancelBody("CANCELLED", "STAY")).andExpect(status().isOk());
        getJson(s.token(), "/api/pensions/" + s.pensionId() + "/guests/" + guestId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stays.length()").value(1))
                .andExpect(jsonPath("$.stays[0].status").value("CANCELLED"))
                .andExpect(jsonPath("$.stays[0].cancelReason").value("CANCELLED"));
    }
}
