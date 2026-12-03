package com.pansiyonapp.booking;

import static com.pansiyonapp.booking.CreateBookingTest.body;
import static com.pansiyonapp.booking.CreateBookingTest.room;
import static com.pansiyonapp.booking.CreateBookingTest.url;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;

class OptionOverrideTest extends ApiTestBase {

    private UUID option(Setup s, UUID room, LocalDate in, LocalDate out, Instant expires) {
        UUID guest = insertGuest(s, "Mustafa Uçar", "+905559998877");
        return testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId(), guest, s.ownerId()), room, in,
                out, "OPTION", expires);
    }

    @Test
    void optionHeldWarnsWithHolder() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "103:2");
        LocalDate d = today();
        Instant expires = Instant.now().plusSeconds(86400);
        UUID held = option(s, r.get("103"), d.plusDays(1), d.plusDays(3), expires);
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3), "[" + room(r.get("103"), 2) + "]", ""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("OPTION_HELD"))
                .andExpect(jsonPath("$.options.length()").value(1))
                .andExpect(jsonPath("$.options[0].roomId").value(r.get("103").toString()))
                .andExpect(jsonPath("$.options[0].roomName").value("103"))
                .andExpect(jsonPath("$.options[0].stayId").value(held.toString()))
                .andExpect(jsonPath("$.options[0].guestName").value("Mustafa Uçar"))
                .andExpect(jsonPath("$.options[0].optionExpiresAt").isNotEmpty());
        assertEquals("OPTION", jdbc.queryForObject("select status from stay where id = ?", String.class, held));
    }

    @Test
    void overrideCancelsOptionAndBooks() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "103:2");
        LocalDate d = today();
        UUID held = option(s, r.get("103"), d.plusDays(1), d.plusDays(3), Instant.now().plusSeconds(86400));
        postJson(s.token(), url(s), body("Ali", d.plusDays(2), d.plusDays(4), "[" + room(r.get("103"), 2) + "]",
                "\"overrideOptions\":true"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.overriddenStayIds.length()").value(1))
                .andExpect(jsonPath("$.overriddenStayIds[0]").value(held.toString()));
        Map<String, Object> row = jdbc.queryForMap(
                "select status, cancel_reason, status_before_cancel, updated_by from stay where id = ?", held);
        assertEquals("CANCELLED", row.get("status"));
        assertEquals("OPTION_OVERRIDDEN", row.get("cancel_reason"));
        assertEquals("OPTION", row.get("status_before_cancel"));
        assertEquals(s.ownerId(), row.get("updated_by"));
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from stay where room_id = ? and status = 'CONFIRMED'", Integer.class, r.get("103")));
    }

    @Test
    void expiredOptionStillHeld() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "103:2");
        LocalDate d = today();
        option(s, r.get("103"), d.plusDays(1), d.plusDays(3), Instant.now().minusSeconds(3600));
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3), "[" + room(r.get("103"), 2) + "]", ""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("OPTION_HELD"));
    }

    @Test
    void realConflictBeatsOverride() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "103:2", "104:2");
        LocalDate d = today();
        UUID held = option(s, r.get("103"), d.plusDays(1), d.plusDays(3), Instant.now().plusSeconds(86400));
        testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("104"), d.plusDays(1),
                d.plusDays(3), "CONFIRMED", null);
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3),
                "[" + room(r.get("103"), 2) + "," + room(r.get("104"), 2) + "]", "\"overrideOptions\":true"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STAY_CONFLICT"));
        assertEquals("OPTION", jdbc.queryForObject("select status from stay where id = ?", String.class, held));
    }

    @Test
    void overrideIsAudited() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "103:2");
        LocalDate d = today();
        UUID held = option(s, r.get("103"), d.plusDays(1), d.plusDays(3), Instant.now().plusSeconds(86400));
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3), "[" + room(r.get("103"), 2) + "]",
                "\"overrideOptions\":true")).andExpect(status().isCreated());
        List<String> changes = jdbc.queryForList(
                "select changes::text from audit_log where entity_type = 'stay' and entity_id = ? and action = 'CANCEL'",
                String.class, held);
        assertEquals(1, changes.size());
        String json = changes.get(0);
        assertEquals("OPTION", JsonPath.read(json, "$.status.from"));
        assertEquals("CANCELLED", JsonPath.read(json, "$.status.to"));
        assertEquals("OPTION_OVERRIDDEN", JsonPath.read(json, "$.cancelReason.to"));
        assertEquals(false, json.contains("Mustafa") || json.contains("Uçar") || json.contains("5559998877"), json);
    }
}
