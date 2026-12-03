package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.jayway.jsonpath.JsonPath;
import com.pansiyonapp.ApiTestBase;

class StayDetailTest extends ApiTestBase {

    private String stayUrl(Setup s, String stayId) {
        return "/api/pensions/" + s.pensionId() + "/stays/" + stayId;
    }

    /** Creates a two-room booking tomorrow..+3 and returns the response JSON. */
    private String twoRoomBooking(Setup s, Map<String, UUID> r) throws Exception {
        LocalDate d = today();
        return postJson(s.token(), CreateBookingTest.url(s), CreateBookingTest.body("Ayse Yilmaz",
                d.plusDays(1), d.plusDays(3),
                "[" + CreateBookingTest.room(r.get("101"), 2) + "," + CreateBookingTest.room(r.get("102"), 3) + "]",
                "")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
    }

    @Test
    void detailHasGuestRoomAndSiblings() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:3");
        String json = twoRoomBooking(s, r);
        String first = JsonPath.read(json, "$.stays[0].id");
        String second = JsonPath.read(json, "$.stays[1].id");
        getJson(s.token(), stayUrl(s, first))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(first))
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.roomName").value("101"))
                .andExpect(jsonPath("$.guest.name").value("Ayse Yilmaz"))
                .andExpect(jsonPath("$.guest.phone").value("+905321234567"))
                .andExpect(jsonPath("$.guest.id").value(JsonPath.<String>read(json, "$.guestId")))
                .andExpect(jsonPath("$.siblings.length()").value(1))
                .andExpect(jsonPath("$.siblings[0].stayId").value(second))
                .andExpect(jsonPath("$.siblings[0].roomId").value(r.get("102").toString()))
                .andExpect(jsonPath("$.siblings[0].roomName").value("102"))
                .andExpect(jsonPath("$.siblings[0].guestCount").value(3))
                .andExpect(jsonPath("$.siblings[0].status").value("CONFIRMED"));
    }

    @Test
    void lastChangeShowsWhoAndWhen() throws Exception {
        Setup s = newPension();
        jdbc.update("update app_user set name = 'Baba Usta' where id = ?", s.ownerId());
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        String json = postJson(s.token(), CreateBookingTest.url(s), CreateBookingTest.body("Ali", d.plusDays(1),
                d.plusDays(2), "[" + CreateBookingTest.room(r.get("101"), 2) + "]", ""))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(json, "$.stays[0].id");
        UUID editor = newUser();
        jdbc.update("update app_user set name = 'Kardes' where id = ?", editor);
        jdbc.update("insert into membership (user_id, pension_id, role, notifications_enabled) values (?, ?, 'EDITOR', true)",
                editor, s.pensionId());
        String editorToken = tokenFor(editor);
        getJson(s.token(), stayUrl(s, id)).andExpect(jsonPath("$.lastChange.userName").value("Baba Usta"));
        // The audit rows carry the test clock; without advancing it they can tie and the order is arbitrary.
        clock.advance(Duration.ofMinutes(1));
        Instant paidAt = clock.instant();
        postJson(editorToken, stayUrl(s, id) + "/payment", "{\"received\":true}").andExpect(status().isOk());
        String detail = getJson(s.token(), stayUrl(s, id))
                .andExpect(jsonPath("$.lastChange.userName").value("Kardes"))
                .andReturn().getResponse().getContentAsString();
        Instant at = Instant.parse(JsonPath.read(detail, "$.lastChange.at"));
        assertTrue(Math.abs(Duration.between(paidAt, at).toMillis()) < 1000, "lastChange.at " + at + " vs " + paidAt);
    }

    @Test
    void otherPensionsStayIs404() throws Exception {
        Setup a = newPension();
        Setup b = newPension();
        Map<String, UUID> r = rooms(a, "101:2");
        LocalDate d = today();
        String json = postJson(a.token(), CreateBookingTest.url(a), CreateBookingTest.body("Ali", d.plusDays(1),
                d.plusDays(2), "[" + CreateBookingTest.room(r.get("101"), 2) + "]", ""))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(json, "$.stays[0].id");
        getJson(b.token(), stayUrl(b, id)).andExpect(status().isNotFound());
        getJson(b.token(), stayUrl(b, UUID.randomUUID().toString())).andExpect(status().isNotFound());
    }

    @Test
    void viewerCanReadDetail() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:3");
        String id = JsonPath.read(twoRoomBooking(s, r), "$.stays[0].id");
        getJson(memberToken(s.pensionId(), "VIEWER"), stayUrl(s, id)).andExpect(status().isOk());
    }
}
