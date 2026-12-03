package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;

class EditStayStatusTest extends ApiTestBase {

    private UUID stay(Setup s, UUID room, LocalDate in, LocalDate out, String status) {
        Instant expiry = "OPTION".equals(status) ? Instant.now().plusSeconds(86400) : null;
        return testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), room, in, out, status,
                expiry);
    }

    private String url(Setup s, UUID id) {
        return "/api/pensions/" + s.pensionId() + "/stays/" + id;
    }

    private static String body(String members) {
        return "{" + members + ",\"overrideOptions\":false}";
    }

    private String dates(LocalDate in, LocalDate out) {
        return "\"checkIn\":\"" + in + "\",\"checkOut\":\"" + out + "\"";
    }

    private String state(UUID id) {
        return jdbc.queryForObject("select status || ' ' || check_in || ' ' || check_out from stay where id = ?",
                String.class, id);
    }

    @Test
    void checkedOutExtendedBecomesCheckedIn() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate t = today();
        UUID id = stay(s, room, t.minusDays(3), t, "CHECKED_OUT");
        patchJson(s.token(), url(s, id), body("\"checkOut\":\"" + t.plusDays(2) + "\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.status").value("CHECKED_IN"));
        assertEquals("CHECKED_IN", jdbc.queryForObject("select status from stay where id = ?", String.class, id));
        String changes = jdbc.queryForObject(
                "select changes::text from audit_log where entity_type = 'stay' and entity_id = ? and action = 'UPDATE'",
                String.class, id);
        assertEquals("CHECKED_OUT", JsonPath.read(changes, "$.status.from"));
        assertEquals("CHECKED_IN", JsonPath.read(changes, "$.status.to"));
    }

    @Test
    void checkedInShortenedBecomesCheckedOut() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate t = today();
        UUID id = stay(s, room, t.minusDays(2), t.plusDays(3), "CHECKED_IN");
        patchJson(s.token(), url(s, id), body("\"checkOut\":\"" + t + "\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.status").value("CHECKED_OUT"));
        assertEquals("CHECKED_OUT", jdbc.queryForObject("select status from stay where id = ?", String.class, id));
    }

    @Test
    void checkedInMovedToFutureRejected() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate t = today();
        UUID id = stay(s, room, t.minusDays(1), t.plusDays(1), "CHECKED_IN");
        String before = state(id);
        patchJson(s.token(), url(s, id), body(dates(t.plusDays(1), t.plusDays(3))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
        assertEquals(before, state(id));
    }

    @Test
    void checkedOutMovedFullyToFutureRejected() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate t = today();
        UUID id = stay(s, room, t.minusDays(3), t, "CHECKED_OUT");
        String before = state(id);
        patchJson(s.token(), url(s, id), body(dates(t.plusDays(1), t.plusDays(3))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
        assertEquals(before, state(id));
    }

    @Test
    void optionMovedToPastRejected() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate t = today();
        UUID id = stay(s, room, t.plusDays(2), t.plusDays(4), "OPTION");
        String before = state(id);
        patchJson(s.token(), url(s, id), body("\"checkIn\":\"" + t.minusDays(1) + "\""))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OPTION_IN_PAST"));
        assertEquals(before, state(id));
    }

    @Test
    void expiredOptionCheckOutEditAllowed() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate t = today();
        UUID id = stay(s, room, t.minusDays(1), t.plusDays(1), "OPTION");
        patchJson(s.token(), url(s, id), body("\"checkOut\":\"" + t.plusDays(2) + "\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.status").value("OPTION"));
        assertEquals("OPTION " + t.minusDays(1) + " " + t.plusDays(2), state(id));
    }

    @Test
    void confirmedMovedToPastKeepsStatus()throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate t = today();
        UUID id = stay(s, room, t.plusDays(1), t.plusDays(3), "CONFIRMED");
        patchJson(s.token(), url(s, id), body(dates(t.minusDays(3), t.minusDays(1))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.status").value("CONFIRMED"));
        assertEquals("CONFIRMED", jdbc.queryForObject("select status from stay where id = ?", String.class, id));
    }

    @Test
    void guestCountOnlyKeepsStatus() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate t = today();
        UUID id = stay(s, room, t.minusDays(3), t, "CHECKED_OUT");
        patchJson(s.token(), url(s, id), body("\"guestCount\":3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.status").value("CHECKED_OUT"));
        assertEquals("CHECKED_OUT", jdbc.queryForObject("select status from stay where id = ?", String.class, id));
    }
}
