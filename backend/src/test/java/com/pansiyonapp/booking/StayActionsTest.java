package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;

class StayActionsTest extends ApiTestBase {

    private String stayUrl(Setup s, UUID stayId) {
        return "/api/pensions/" + s.pensionId() + "/stays/" + stayId;
    }

    private UUID book(Setup s, UUID room, LocalDate in, LocalDate out, String extra) throws Exception {
        String json = postJson(s.token(), CreateBookingTest.url(s), CreateBookingTest.body("Ali", in, out,
                "[" + CreateBookingTest.room(room, 2) + "]", extra))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(json, "$.stays[0].id"));
    }

    @Test
    void checkInToday() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d, d.plusDays(2), "");
        postJson(s.token(), stayUrl(s, id) + "/check-in", "{}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CHECKED_IN"));
        assertEquals("CHECKED_IN", jdbc.queryForObject("select status from stay where id = ?", String.class, id));
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from audit_log where entity_id = ? and action = 'CHECK_IN'", Integer.class, id));
        assertEquals(s.ownerId(), jdbc.queryForObject("select updated_by from stay where id = ?", UUID.class, id));
    }

    @Test
    void checkInFutureRejected() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d.plusDays(1), d.plusDays(2), "");
        postJson(s.token(), stayUrl(s, id) + "/check-in", "{}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
    }

    @Test
    void checkInFromOptionConfirms() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d, d.plusDays(2), "\"option\":true");
        postJson(s.token(), stayUrl(s, id) + "/check-in", "{}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CHECKED_IN"))
                .andExpect(jsonPath("$.optionExpiresAt").isEmpty());
    }

    @Test
    void checkInUsesIstanbulDay() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate tomorrowUtc = LocalDate.now(ZoneOffset.UTC).plusDays(1);
        setUtc(tomorrowUtc, LocalTime.of(22, 30));
        // 22:30 UTC is already the day after in Istanbul
        LocalDate istanbulDay = today();
        assertEquals(tomorrowUtc.plusDays(1), istanbulDay);
        UUID id = book(s, room, istanbulDay, istanbulDay.plusDays(1), "");
        postJson(s.token(), stayUrl(s, id) + "/check-in", "{}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CHECKED_IN"));
    }

    @Test
    void paymentToggles() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d.plusDays(1), d.plusDays(2), "");
        postJson(s.token(), stayUrl(s, id) + "/payment", "{\"received\":true}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.paymentReceived").value(true));
        postJson(s.token(), stayUrl(s, id) + "/payment", "{\"received\":false}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.paymentReceived").value(false));
        assertEquals(2, jdbc.queryForObject(
                "select count(*) from audit_log where entity_id = ? and action = 'PAYMENT'", Integer.class, id));
    }

    @Test
    void paymentOnCancelledStayRejected() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID booking = testDb().insertBooking(s.pensionId());
        UUID id = testDb().insertCancelledStay(s.pensionId(), booking, room, d.plusDays(1), d.plusDays(2),
                "CANCELLED", "CONFIRMED");
        postJson(s.token(), stayUrl(s, id) + "/payment", "{\"received\":true}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STAY_CANCELLED"));
    }

    @Test
    void confirmOption() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d.plusDays(1), d.plusDays(2), "\"option\":true");
        postJson(s.token(), stayUrl(s, id) + "/confirm", "{}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.optionExpiresAt").isEmpty());
        postJson(s.token(), stayUrl(s, id) + "/confirm", "{}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
    }

    @Test
    void extendOptionExpiry() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d.plusDays(3), d.plusDays(4), "\"option\":true");
        Instant later = Instant.now().plus(3, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        postJson(s.token(), stayUrl(s, id) + "/option-expiry", "{\"optionExpiresAt\":\"" + later + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.optionExpiresAt").value(later.toString()));
        Instant past = Instant.now().minus(1, ChronoUnit.HOURS);
        postJson(s.token(), stayUrl(s, id) + "/option-expiry", "{\"optionExpiresAt\":\"" + past + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OPTION_EXPIRY_IN_PAST"));
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from audit_log where entity_id = ? and action = 'OPTION_EXPIRY'", Integer.class, id));
    }

    @Test
    void extendOptionOnConfirmedRejected() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d.plusDays(1), d.plusDays(2), "");
        Instant later = Instant.now().plus(3, ChronoUnit.DAYS);
        postJson(s.token(), stayUrl(s, id) + "/option-expiry", "{\"optionExpiresAt\":\"" + later + "\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
    }

    @Test
    void stayActionsViewerIs403() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d, d.plusDays(2), "");
        String viewer = memberToken(s.pensionId(), "VIEWER");
        postJson(viewer, stayUrl(s, id) + "/check-in", "{}").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_ROLE"));
        postJson(viewer, stayUrl(s, id) + "/payment", "{\"received\":true}").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("INSUFFICIENT_ROLE"));
        postJson(viewer, stayUrl(s, id) + "/confirm", "{}").andExpect(status().isForbidden());
        postJson(viewer, stayUrl(s, id) + "/option-expiry", "{\"optionExpiresAt\":\"2099-01-01T00:00:00Z\"}")
                .andExpect(status().isForbidden());
    }

    @Test
    void stayActionsOtherPensionIs404() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d, d.plusDays(2), "");
        String outsider = tokenFor(newUser());
        postJson(outsider, stayUrl(s, id) + "/check-in", "{}").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        postJson(outsider, stayUrl(s, id) + "/payment", "{\"received\":true}").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        assertEquals("CONFIRMED", jdbc.queryForObject("select status from stay where id = ?", String.class, id));
        assertEquals(false, jdbc.queryForObject("select payment_received from stay where id = ?", Boolean.class, id));
    }
}
