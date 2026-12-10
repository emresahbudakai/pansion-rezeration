package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;

class UndoCheckInTest extends ApiTestBase {

    private static String url(Setup s, String action) {
        return "/api/pensions/" + s.pensionId() + "/stays/" + action;
    }

    private static String body(UUID... ids) {
        return "{\"stayIds\":[" + String.join(",", Arrays.stream(ids).map(i -> "\"" + i + "\"").toList()) + "]}";
    }

    /** Two stays of one booking from today; room 101 and 102. */
    private List<UUID> bookTwo(Setup s) throws Exception {
        var r = rooms(s, "101:2", "102:2");
        String roomsJson = "[" + CreateBookingTest.room(r.get("101"), 2) + ","
                + CreateBookingTest.room(r.get("102"), 2) + "]";
        String json = postJson(s.token(), CreateBookingTest.url(s),
                CreateBookingTest.body("Ali", today(), today().plusDays(2), roomsJson, ""))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return List.of(UUID.fromString(JsonPath.read(json, "$.stays[0].id")),
                UUID.fromString(JsonPath.read(json, "$.stays[1].id")));
    }

    private String statusOf(UUID id) {
        return jdbc.queryForObject("select status from stay where id = ?", String.class, id);
    }

    @Test
    void checkedInStaysGoBackToConfirmedAndCanCheckInAgain() throws Exception {
        Setup s = newPension();
        List<UUID> ids = bookTwo(s);
        postJson(s.token(), url(s, "check-in"), body(ids.get(0), ids.get(1))).andExpect(status().isOk());

        postJson(s.token(), url(s, "undo-check-in"), body(ids.get(0), ids.get(1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].status").value("CONFIRMED"))
                .andExpect(jsonPath("$[1].status").value("CONFIRMED"));
        for (UUID id : ids) {
            assertEquals("CONFIRMED", statusOf(id));
            assertEquals(1, jdbc.queryForObject(
                    "select count(*) from audit_log where entity_id = ? and action = 'UNDO_CHECK_IN'", Integer.class,
                    id));
        }
        postJson(s.token(), url(s, "check-in"), body(ids.get(0))).andExpect(status().isOk());
        assertEquals("CHECKED_IN", statusOf(ids.get(0)));
    }

    @Test
    void oneStayThatIsNotCheckedInRefusesAll() throws Exception {
        Setup s = newPension();
        List<UUID> ids = bookTwo(s);
        postJson(s.token(), url(s, "check-in"), body(ids.get(0))).andExpect(status().isOk());
        postJson(s.token(), url(s, "undo-check-in"), body(ids.get(0), ids.get(1)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
        assertEquals("CHECKED_IN", statusOf(ids.get(0)));
    }

    @Test
    void otherPensionIs404AndViewerIs403() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        UUID id = bookTwo(a).get(0);
        postJson(a.token(), url(a, "check-in"), body(id)).andExpect(status().isOk());
        postJson(b.token(), url(b, "undo-check-in"), body(id)).andExpect(status().isNotFound());
        postJson(memberToken(a.pensionId(), "VIEWER"), url(a, "undo-check-in"), body(id))
                .andExpect(status().isForbidden());
        assertEquals("CHECKED_IN", statusOf(id));
    }
}
