package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;

class CheckInManyTest extends ApiTestBase {

    private String url(Setup s) {
        return "/api/pensions/" + s.pensionId() + "/stays/check-in";
    }

    private static String body(UUID... ids) {
        return "{\"stayIds\":[" + String.join(",", Arrays.stream(ids).map(i -> "\"" + i + "\"").toList()) + "]}";
    }

    private List<UUID> book(Setup s, LocalDate in, LocalDate out, UUID... rooms) throws Exception {
        String roomsJson = "[" + String.join(",",
                Arrays.stream(rooms).map(r -> CreateBookingTest.room(r, 2)).toList()) + "]";
        String json = postJson(s.token(), CreateBookingTest.url(s),
                CreateBookingTest.body("Ali", in, out, roomsJson, ""))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        int n = JsonPath.<List<?>>read(json, "$.stays").size();
        return java.util.stream.IntStream.range(0, n)
                .mapToObj(i -> UUID.fromString(JsonPath.read(json, "$.stays[" + i + "].id"))).toList();
    }

    private String statusOf(UUID id) {
        return jdbc.queryForObject("select status from stay where id = ?", String.class, id);
    }

    @Test
    void checkInManyChecksInAllRoomsOfBooking() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        List<UUID> ids = book(s, d, d.plusDays(2), r.get("101"), r.get("102"));
        postJson(s.token(), url(s), body(ids.get(0), ids.get(1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].status").value("CHECKED_IN"))
                .andExpect(jsonPath("$[1].status").value("CHECKED_IN"));
        for (UUID id : ids) {
            assertEquals("CHECKED_IN", statusOf(id));
            assertEquals(1, jdbc.queryForObject(
                    "select count(*) from audit_log where entity_id = ? and action = 'CHECK_IN'", Integer.class, id));
        }
    }

    @Test
    void checkInManyIsAllOrNothing() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        UUID now = book(s, d, d.plusDays(2), r.get("101")).get(0);
        UUID later = book(s, d.plusDays(1), d.plusDays(2), r.get("102")).get(0);
        postJson(s.token(), url(s), body(now, later))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
        assertEquals("CONFIRMED", statusOf(now));
        assertEquals("CONFIRMED", statusOf(later));
    }

    @Test
    void checkInManyWithStayOfOtherPensionIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        LocalDate d = today();
        UUID mine = book(a, d, d.plusDays(1), rooms(a, "101:2").get("101")).get(0);
        UUID theirs = book(b, d, d.plusDays(1), rooms(b, "101:2").get("101")).get(0);
        postJson(a.token(), url(a), body(mine, theirs)).andExpect(status().isNotFound());
        assertEquals("CONFIRMED", statusOf(mine));
        assertEquals("CONFIRMED", statusOf(theirs));
    }

    @Test
    void checkInManyRequiresEditor() throws Exception {
        Setup s = newPension();
        LocalDate d = today();
        UUID id = book(s, d, d.plusDays(1), rooms(s, "101:2").get("101")).get(0);
        postJson(memberToken(s.pensionId(), "VIEWER"), url(s), body(id)).andExpect(status().isForbidden());
        assertEquals("CONFIRMED", statusOf(id));
    }

    @Test
    void checkInManyCountsDuplicateIdsOnce() throws Exception {
        Setup s = newPension();
        LocalDate d = today();
        UUID id = book(s, d, d.plusDays(1), rooms(s, "101:2").get("101")).get(0);
        postJson(s.token(), url(s), body(id, id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
    }
}
