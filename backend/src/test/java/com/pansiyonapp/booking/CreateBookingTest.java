package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;

class CreateBookingTest extends ApiTestBase {

    static final String PHONE = "+905321234567";

    static String url(Setup s) {
        return "/api/pensions/" + s.pensionId() + "/bookings";
    }

    /**
     * Request body; {@code extra} is spliced in as raw JSON members (may be empty). The required booleans
     * default to false unless {@code extra} sets them.
     */
    static String body(String name, LocalDate in, LocalDate out, String roomsJson, String extra) {
        StringBuilder members = new StringBuilder(extra);
        for (String flag : new String[] {"option", "depositReceived", "overrideOptions"}) {
            if (!extra.contains("\"" + flag + "\"")) {
                members.append(members.isEmpty() ? "" : ",").append("\"").append(flag).append("\":false");
            }
        }
        return """
                {"phone":"0532 123 45 67","name":"%s","checkIn":"%s","checkOut":"%s","rooms":%s,%s}
                """.formatted(name, in, out, roomsJson, members);
    }

    static String room(UUID id, int guests) {
        return "{\"roomId\":\"%s\",\"guestCount\":%d}".formatted(id, guests);
    }

    /** A room with its own dates; {@code null} leaves that member out. */
    static String room(UUID id, int guests, LocalDate in, LocalDate out) {
        return "{\"roomId\":\"%s\",\"guestCount\":%d%s%s}".formatted(id, guests,
                in == null ? "" : ",\"checkIn\":\"" + in + "\"", out == null ? "" : ",\"checkOut\":\"" + out + "\"");
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    @Test
    void singleRoomBooking() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        String json = postJson(s.token(), url(s), body("Ali Veli", d.plusDays(1), d.plusDays(3),
                "[" + room(r.get("101"), 2) + "]", ""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stays.length()").value(1))
                .andExpect(jsonPath("$.stays[0].status").value("CONFIRMED"))
                .andExpect(jsonPath("$.stays[0].roomId").value(r.get("101").toString()))
                .andExpect(jsonPath("$.stays[0].guestCount").value(2))
                .andExpect(jsonPath("$.stays[0].optionExpiresAt").isEmpty())
                .andExpect(jsonPath("$.overriddenStayIds.length()").value(0))
                .andReturn().getResponse().getContentAsString();
        UUID guestId = UUID.fromString(JsonPath.read(json, "$.guestId"));
        UUID bookingId = UUID.fromString(JsonPath.read(json, "$.bookingId"));
        assertEquals(PHONE, jdbc.queryForObject("select phone_e164 from guest where id = ?", String.class, guestId));
        assertEquals(1, count("select count(*) from booking where pension_id = ? and contact_guest_id = ?",
                s.pensionId(), guestId));
        assertEquals(1, count("select count(*) from stay where booking_id = ?", bookingId));
        assertEquals(bookingId.toString(), JsonPath.read(json, "$.stays[0].bookingId"));
    }

    @Test
    void multiRoomSharesDatesPerRoomGuests() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:3");
        LocalDate d = today();
        String json = postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3),
                "[" + room(r.get("101"), 2) + "," + room(r.get("102"), 3) + "]", ""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stays.length()").value(2))
                .andExpect(jsonPath("$.stays[0].roomId").value(r.get("101").toString()))
                .andExpect(jsonPath("$.stays[0].guestCount").value(2))
                .andExpect(jsonPath("$.stays[1].roomId").value(r.get("102").toString()))
                .andExpect(jsonPath("$.stays[1].guestCount").value(3))
                .andExpect(jsonPath("$.stays[1].checkIn").value(d.plusDays(1).toString()))
                .andExpect(jsonPath("$.stays[1].checkOut").value(d.plusDays(3).toString()))
                .andReturn().getResponse().getContentAsString();
        UUID bookingId = UUID.fromString(JsonPath.read(json, "$.bookingId"));
        assertEquals(bookingId.toString(), JsonPath.read(json, "$.stays[1].bookingId"));
        assertEquals(2, count("select count(*) from stay where booking_id = ?", bookingId));
    }

    @Test
    void roomOwnDatesSavedPerStay() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        String json = postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(6),
                "[" + room(r.get("101"), 2) + "," + room(r.get("102"), 2, d.plusDays(1), d.plusDays(3)) + "]", ""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stays[0].checkIn").value(d.plusDays(1).toString()))
                .andExpect(jsonPath("$.stays[0].checkOut").value(d.plusDays(6).toString()))
                .andExpect(jsonPath("$.stays[1].checkIn").value(d.plusDays(1).toString()))
                .andExpect(jsonPath("$.stays[1].checkOut").value(d.plusDays(3).toString()))
                .andReturn().getResponse().getContentAsString();
        UUID bookingId = UUID.fromString(JsonPath.read(json, "$.bookingId"));
        assertEquals(d.plusDays(3), jdbc.queryForObject(
                "select check_out from stay where booking_id = ? and room_id = ?", LocalDate.class, bookingId,
                r.get("102")));
    }

    @Test
    void roomOwnDatesNeedBothAndValidRange() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3),
                "[" + room(r.get("101"), 2, d.plusDays(1), null) + "]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DATES"));
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3),
                "[" + room(r.get("101"), 2, null, d.plusDays(3)) + "]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DATES"));
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3),
                "[" + room(r.get("101"), 2, d.plusDays(2), d.plusDays(2)) + "]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DATES"));
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3),
                "[" + room(r.get("101"), 2, d, d.plusDays(366)) + "]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("STAY_TOO_LONG"));
        assertEquals(0, count("select count(*) from booking where pension_id = ?", s.pensionId()));
    }

    @Test
    void roomOwnDatesFollowStatusRules() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        String rooms = "[" + room(r.get("101"), 2) + "," + room(r.get("102"), 2, d.minusDays(1), d.plusDays(2)) + "]";
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3), rooms, ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("GUEST_PRESENT_REQUIRED"));
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3), rooms, "\"option\":true"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("OPTION_IN_PAST"));
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3), rooms, "\"guestPresent\":true"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stays[0].status").value("CONFIRMED"))
                .andExpect(jsonPath("$.stays[1].status").value("CHECKED_IN"));
    }

    @Test
    void knownPhoneReusesGuestAndUpdatesName() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        UUID existing = insertGuest(s, "Ali", PHONE);
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali Veli", d.plusDays(1), d.plusDays(2), "[" + room(r.get("101"), 1) + "]",
                "")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.guestId").value(existing.toString()));
        assertEquals("Ali Veli", jdbc.queryForObject("select name from guest where id = ?", String.class, existing));
        assertEquals(1, count("select count(*) from guest where pension_id = ?", s.pensionId()));
    }

    @Test
    void optionDefaultsToTomorrow18Istanbul() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        Instant expected = d.plusDays(1).atTime(18, 0).atZone(ISTANBUL).toInstant();
        String json = postJson(s.token(), url(s), body("Ali", d.plusDays(5), d.plusDays(7),
                "[" + room(r.get("101"), 2) + "]", "\"option\":true"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stays[0].status").value("OPTION"))
                .andReturn().getResponse().getContentAsString();
        assertEquals(expected, Instant.parse(JsonPath.read(json, "$.stays[0].optionExpiresAt")));
    }

    @Test
    void explicitOptionExpiryKept() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        Instant expiry = clock.instant().plusSeconds(3 * 86400).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
        String json = postJson(s.token(), url(s), body("Ali", d.plusDays(5), d.plusDays(7),
                "[" + room(r.get("101"), 2) + "]", "\"option\":true,\"optionExpiresAt\":\"" + expiry + "\""))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        assertEquals(expiry, Instant.parse(JsonPath.read(json, "$.stays[0].optionExpiresAt")));
    }

    @Test
    void pastOptionExpiryRejected() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        Instant past = clock.instant().minusSeconds(60);
        postJson(s.token(), url(s), body("Ali", d.plusDays(5), d.plusDays(7), "[" + room(r.get("101"), 2) + "]",
                "\"option\":true,\"optionExpiresAt\":\"" + past + "\""))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OPTION_EXPIRY_IN_PAST"));
        assertEquals(0, count("select count(*) from booking where pension_id = ?", s.pensionId()));
    }

    @Test
    void depositOnFirstRoomOnly() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:3");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d.plusDays(1), d.plusDays(3),
                "[" + room(r.get("102"), 2) + "," + room(r.get("101"), 2) + "]",
                "\"depositReceived\":true,\"depositAmountMinor\":50000"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stays[0].roomId").value(r.get("102").toString()))
                .andExpect(jsonPath("$.stays[0].depositReceived").value(true))
                .andExpect(jsonPath("$.stays[0].depositAmountMinor").value(50000))
                .andExpect(jsonPath("$.stays[0].currency").value("TRY"))
                .andExpect(jsonPath("$.stays[1].depositReceived").value(false))
                .andExpect(jsonPath("$.stays[1].depositAmountMinor").isEmpty())
                .andExpect(jsonPath("$.stays[1].currency").isEmpty());
    }

    @Test
    void ongoingStayAsksPresence() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2", "103:2");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d.minusDays(2), d.plusDays(2), "[" + room(r.get("101"), 2) + "]",
                "")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("GUEST_PRESENT_REQUIRED"));
        postJson(s.token(), url(s), body("Ali", d.minusDays(2), d.plusDays(2), "[" + room(r.get("102"), 2) + "]",
                "\"guestPresent\":true")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.stays[0].status").value("CHECKED_IN"));
        postJson(s.token(), url(s), body("Ali", d.minusDays(2), d.plusDays(2), "[" + room(r.get("103"), 2) + "]",
                "\"guestPresent\":false")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.stays[0].status").value("CONFIRMED"));
    }

    @Test
    void finishedStayIsCheckedOut() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d.minusDays(5), d.minusDays(2), "[" + room(r.get("101"), 2) + "]",
                "")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.stays[0].status").value("CHECKED_OUT"));
    }

    @Test
    void pastOptionRejected() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d.minusDays(2), d.plusDays(2), "[" + room(r.get("101"), 2) + "]",
                "\"option\":true")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OPTION_IN_PAST"));
        postJson(s.token(), url(s), body("Ali", d.minusDays(5), d.minusDays(2), "[" + room(r.get("101"), 2) + "]",
                "\"option\":true")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("OPTION_IN_PAST"));
    }

    @Test
    void istanbulDateAtUtcLateEvening() throws Exception {
        LocalDate utcTomorrow = LocalDate.now(ZoneOffset.UTC).plusDays(1);
        setUtc(utcTomorrow, LocalTime.of(22, 30));
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate istanbulDay = utcTomorrow.plusDays(1);
        assertEquals(istanbulDay, today());
        // In UTC the stay would start today (no presence question); in Istanbul it started yesterday.
        postJson(s.token(), url(s), body("Ali", istanbulDay.minusDays(1), istanbulDay.plusDays(1),
                "[" + room(r.get("101"), 2) + "]", ""))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("GUEST_PRESENT_REQUIRED"));
    }

    @Test
    void invalidDatesRejected() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d, d, "[" + room(r.get("101"), 2) + "]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DATES"));
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(366), "[" + room(r.get("101"), 2) + "]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("STAY_TOO_LONG"));
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(365), "[" + room(r.get("101"), 2) + "]", ""))
                .andExpect(status().isCreated());
    }

    @Test
    void validationRejected() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(1), "[" + room(r.get("101"), 51) + "]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(1), "[]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(1), "[" + room(r.get("101"), 1) + "]",
                "\"depositAmountMinor\":-1"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        postJson(s.token(), url(s), body("x".repeat(81), d, d.plusDays(1), "[" + room(r.get("101"), 1) + "]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        // The flags without "?" in the contract are required (Jackson 3 rejects a missing primitive).
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(1), "[" + room(r.get("101"), 1) + "]", "")
                .replace(",\"overrideOptions\":false", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        assertEquals(0, count("select count(*) from booking where pension_id = ?", s.pensionId()));
    }

    @Test
    void invalidPhoneRejected() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(1), "[" + room(r.get("101"), 1) + "]", "")
                .replace("0532 123 45 67", "123"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PHONE"));
    }

    @Test
    void duplicateRoomRejected() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(1),
                "[" + room(r.get("101"), 1) + "," + room(r.get("101"), 2) + "]", ""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("DUPLICATE_ROOM"));
    }

    @Test
    void archivedRoomRejected() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        jdbc.update("update room set archived_at = now() where id = ?", r.get("101"));
        LocalDate d = today();
        postJson(s.token(), url(s), body("Ali", d, d.plusDays(1), "[" + room(r.get("101"), 1) + "]", ""))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ROOM_ARCHIVED"));
    }

    @Test
    void otherPensionsRoomIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        Map<String, UUID> ra = rooms(a, "101:2");
        Map<String, UUID> rb = rooms(b, "201:2");
        LocalDate d = today();
        postJson(a.token(), url(a), body("Ali", d, d.plusDays(1),
                "[" + room(ra.get("101"), 1) + "," + room(rb.get("201"), 1) + "]", ""))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
        postJson(a.token(), url(a), body("Ali", d, d.plusDays(1), "[" + room(UUID.randomUUID(), 1) + "]", ""))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
        assertEquals(0, count("select count(*) from guest where pension_id = ?", a.pensionId()));
        assertEquals(0, count("select count(*) from booking where pension_id = ?", a.pensionId()));
        assertEquals(0, count("select count(*) from stay where room_id = ?", rb.get("201")));
    }

    @Test
    void viewerCannotBook() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        String viewer = memberToken(s.pensionId(), "VIEWER");
        LocalDate d = today();
        postJson(viewer, url(s), body("Ali", d, d.plusDays(1), "[" + room(r.get("101"), 1) + "]", ""))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("INSUFFICIENT_ROLE"));
        String editor = memberToken(s.pensionId(), "EDITOR");
        postJson(editor, url(s), body("Ali", d, d.plusDays(1), "[" + room(r.get("101"), 1) + "]", ""))
                .andExpect(status().isCreated());
    }

    @Test
    void auditHasNoGuestName() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        String json = postJson(s.token(), url(s), body("Zeynep Kılıç", d.plusDays(1), d.plusDays(2),
                "[" + room(r.get("101"), 1) + "," + room(r.get("102"), 1) + "]", ""))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        UUID bookingId = UUID.fromString(JsonPath.read(json, "$.bookingId"));
        String guestId = JsonPath.read(json, "$.guestId");
        assertEquals(1, count("select count(*) from audit_log where entity_type = 'booking' and entity_id = ? "
                + "and action = 'CREATE' and changes -> 'contactGuestId' ->> 'to' = ?", bookingId, guestId));
        assertEquals(2, count("select count(*) from audit_log a join stay s on s.id = a.entity_id "
                + "where a.entity_type = 'stay' and a.action = 'CREATE' and s.booking_id = ? "
                + "and a.changes -> 'roomId' ->> 'to' = s.room_id::text", bookingId));
        for (String changes : jdbc.queryForList("select changes::text from audit_log where pension_id = ?",
                String.class, s.pensionId())) {
            assertFalse(changes.contains("Zeynep") || changes.contains("Kılıç"), changes);
            assertFalse(changes.contains("5321234567"), changes);
        }
    }
}
