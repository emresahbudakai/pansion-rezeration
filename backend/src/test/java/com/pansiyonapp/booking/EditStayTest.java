package com.pansiyonapp.booking;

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

class EditStayTest extends ApiTestBase {

    private String stayUrl(Setup s, UUID stayId) {
        return "/api/pensions/" + s.pensionId() + "/stays/" + stayId;
    }

    private UUID book(Setup s, UUID room, LocalDate in, LocalDate out, String extra) throws Exception {
        String json = postJson(s.token(), CreateBookingTest.url(s), CreateBookingTest.body("Ali", in, out,
                "[" + CreateBookingTest.room(room, 2) + "]", extra))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(json, "$.stays[0].id"));
    }

    private static String patch(String members) {
        return "{" + members + (members.contains("overrideOptions") ? "" : (members.isEmpty() ? "" : ",")
                + "\"overrideOptions\":false") + "}";
    }

    private String row(UUID stayId) {
        return jdbc.queryForObject("select room_id || ' ' || check_in || ' ' || check_out from stay where id = ?",
                String.class, stayId);
    }

    @Test
    void extendOneNight() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d, d.plusDays(2), "");
        patchJson(s.token(), stayUrl(s, id), patch("\"checkOut\":\"" + d.plusDays(3) + "\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.checkOut").value(d.plusDays(3).toString()))
                .andExpect(jsonPath("$.stay.checkIn").value(d.toString()))
                .andExpect(jsonPath("$.overriddenStayIds.length()").value(0));
        assertEquals(d.plusDays(3), jdbc.queryForObject("select check_out from stay where id = ?", LocalDate.class, id));
        assertEquals(s.ownerId(), jdbc.queryForObject("select updated_by from stay where id = ?", UUID.class, id));
    }

    @Test
    void extendIntoNextGuestConflicts() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2", "103:2");
        LocalDate d = today();
        UUID id = book(s, r.get("101"), d, d.plusDays(2), "");
        book(s, r.get("101"), d.plusDays(2), d.plusDays(4), "");
        String before = row(id);
        // ignoreStayIds = {sid}: the stay's own room is the wanted room (excluded), other rooms are free
        patchJson(s.token(), stayUrl(s, id), patch("\"checkOut\":\"" + d.plusDays(3) + "\""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STAY_CONFLICT"))
                .andExpect(jsonPath("$.conflicts.length()").value(1))
                .andExpect(jsonPath("$.conflicts[0].roomId").value(r.get("101").toString()))
                .andExpect(jsonPath("$.freeRooms.length()").value(2))
                .andExpect(jsonPath("$.freeRooms[0].name").value("102"))
                .andExpect(jsonPath("$.freeRooms[1].name").value("103"));
        assertEquals(before, row(id));
    }

    @Test
    void conflictFreeRoomsIncludeOwnRoomOfMovedStay() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        UUID id = book(s, r.get("101"), d, d.plusDays(2), "");
        book(s, r.get("102"), d, d.plusDays(2), "");
        // 101 holds only the moved stay itself, so it must be offered as free (ignoreStayIds non-empty)
        patchJson(s.token(), stayUrl(s, id), patch("\"roomId\":\"" + r.get("102") + "\""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STAY_CONFLICT"))
                .andExpect(jsonPath("$.freeRooms.length()").value(1))
                .andExpect(jsonPath("$.freeRooms[0].roomId").value(r.get("101").toString()));
    }

    @Test
    void moveRoomMovesWholeStay() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        UUID id = book(s, r.get("101"), d.plusDays(1), d.plusDays(3), "");
        patchJson(s.token(), stayUrl(s, id), patch("\"roomId\":\"" + r.get("102") + "\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.roomId").value(r.get("102").toString()))
                .andExpect(jsonPath("$.stay.checkIn").value(d.plusDays(1).toString()))
                .andExpect(jsonPath("$.stay.checkOut").value(d.plusDays(3).toString()));
        assertEquals(r.get("102") + " " + d.plusDays(1) + " " + d.plusDays(3), row(id));
    }

    @Test
    void moveIntoOptionNeedsOverride() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        UUID id = book(s, r.get("101"), d.plusDays(1), d.plusDays(3), "");
        UUID guest = insertGuest(s, "Mustafa Uçar", "+905559998877");
        UUID option = testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId(), guest, s.ownerId()),
                r.get("102"), d.plusDays(1), d.plusDays(3), "OPTION", Instant.now().plusSeconds(86400));
        patchJson(s.token(), stayUrl(s, id), patch("\"roomId\":\"" + r.get("102") + "\""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("OPTION_HELD"));
        assertEquals("OPTION", jdbc.queryForObject("select status from stay where id = ?", String.class, option));
        patchJson(s.token(), stayUrl(s, id), patch("\"roomId\":\"" + r.get("102") + "\",\"overrideOptions\":true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.roomId").value(r.get("102").toString()))
                .andExpect(jsonPath("$.overriddenStayIds[0]").value(option.toString()));
        assertEquals("CANCELLED", jdbc.queryForObject("select status from stay where id = ?", String.class, option));
    }

    @Test
    void shrinkDoesNotConflictWithSelf() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d, d.plusDays(5), "");
        patchJson(s.token(), stayUrl(s, id),
                patch("\"checkIn\":\"" + d.plusDays(1) + "\",\"checkOut\":\"" + d.plusDays(3) + "\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.checkIn").value(d.plusDays(1).toString()))
                .andExpect(jsonPath("$.stay.checkOut").value(d.plusDays(3).toString()));
    }

    @Test
    void editCancelledRejected() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d.plusDays(1), d.plusDays(2), "");
        jdbc.update("update stay set status = 'CANCELLED', cancel_reason = 'CANCELLED', status_before_cancel = 'CONFIRMED' where id = ?", id);
        patchJson(s.token(), stayUrl(s, id), patch("\"guestCount\":3"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STAY_CANCELLED"));
    }

    @Test
    void moveToArchivedRoomRejected() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        UUID id = book(s, r.get("101"), d.plusDays(1), d.plusDays(2), "");
        jdbc.update("update room set archived_at = now() where id = ?", r.get("102"));
        patchJson(s.token(), stayUrl(s, id), patch("\"roomId\":\"" + r.get("102") + "\""))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ROOM_ARCHIVED"));
    }

    @Test
    void moveToOtherPensionsRoomIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID ra = rooms(a, "101:2").get("101");
        UUID rb = rooms(b, "201:2").get("201");
        LocalDate d = today();
        UUID id = book(a, ra, d.plusDays(1), d.plusDays(2), "");
        String before = row(id);
        patchJson(a.token(), stayUrl(a, id), patch("\"roomId\":\"" + rb + "\""))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
        assertEquals(before, row(id));
    }

    @Test
    void invalidDatesAndTooLong() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d.plusDays(1), d.plusDays(3), "");
        patchJson(s.token(), stayUrl(s, id), patch("\"checkOut\":\"" + d.plusDays(1) + "\""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DATES"));
        patchJson(s.token(), stayUrl(s, id), patch("\"checkOut\":\"" + d.plusDays(367) + "\""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("STAY_TOO_LONG"));
    }

    @Test
    void viewerCannotEdit() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d.plusDays(1), d.plusDays(2), "");
        patchJson(memberToken(s.pensionId(), "VIEWER"), stayUrl(s, id), patch("\"guestCount\":3"))
                .andExpect(status().isForbidden());
    }

    @Test
    void editsGuestCountAndDeposit() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d.plusDays(1), d.plusDays(2), "");
        patchJson(s.token(), stayUrl(s, id),
                patch("\"guestCount\":4,\"depositReceived\":true,\"depositAmountMinor\":50000"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stay.guestCount").value(4))
                .andExpect(jsonPath("$.stay.depositReceived").value(true))
                .andExpect(jsonPath("$.stay.depositAmountMinor").value(50000))
                .andExpect(jsonPath("$.stay.currency").isNotEmpty());
        patchJson(s.token(), stayUrl(s, id), patch("\"guestCount\":51"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void editAuditsChangedFieldsOnly() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d, d.plusDays(2), "");
        // checkIn and guestCount are sent but unchanged
        patchJson(s.token(), stayUrl(s, id), patch(
                "\"checkIn\":\"" + d + "\",\"guestCount\":2,\"checkOut\":\"" + d.plusDays(3) + "\""))
                .andExpect(status().isOk());
        List<String> changes = jdbc.queryForList(
                "select changes::text from audit_log where entity_type = 'stay' and entity_id = ? and action = 'UPDATE'",
                String.class, id);
        assertEquals(1, changes.size());
        Map<String, Object> map = JsonPath.read(changes.get(0), "$");
        assertEquals(List.of("checkOut"), List.copyOf(map.keySet()));
        assertEquals(d.plusDays(2).toString(), JsonPath.read(changes.get(0), "$.checkOut.from"));
        assertEquals(d.plusDays(3).toString(), JsonPath.read(changes.get(0), "$.checkOut.to"));
    }

    @Test
    void noChangeWritesNothing() throws Exception {
        Setup s = newPension();
        UUID room = rooms(s, "101:2").get("101");
        LocalDate d = today();
        UUID id = book(s, room, d, d.plusDays(2), "");
        Instant updatedAt = jdbc.queryForObject("select updated_at from stay where id = ?", java.sql.Timestamp.class, id)
                .toInstant();
        patchJson(s.token(), stayUrl(s, id), patch("\"checkOut\":\"" + d.plusDays(2) + "\""))
                .andExpect(status().isOk());
        assertEquals(0, jdbc.queryForObject(
                "select count(*) from audit_log where entity_id = ? and action = 'UPDATE'", Integer.class, id));
        assertEquals(updatedAt, jdbc.queryForObject("select updated_at from stay where id = ?",
                java.sql.Timestamp.class, id).toInstant());
    }
}
