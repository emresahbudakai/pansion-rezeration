package com.pansiyonapp.booking;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.pansiyonapp.ApiTestBase;

class AvailabilityTest extends ApiTestBase {

    private String url(Setup s, LocalDate in, LocalDate out, int guests) {
        return "/api/pensions/" + s.pensionId() + "/availability?checkIn=" + in + "&checkOut=" + out
                + "&guests=" + guests;
    }

    @Test
    void bestFitFirst() throws Exception {
        Setup s = newPension();
        rooms(s, "101:2", "102:3", "103:5", "104:3");
        LocalDate d = today();
        getJson(s.token(), url(s, d, d.plusDays(2), 3)).andExpect(status().isOk())
                .andExpect(jsonPath("$.rooms.length()").value(3))
                .andExpect(jsonPath("$.rooms[0].name").value("102"))
                .andExpect(jsonPath("$.rooms[1].name").value("104"))
                .andExpect(jsonPath("$.rooms[2].name").value("103"))
                .andExpect(jsonPath("$.rooms[0].beds").value(3));
    }

    @Test
    void optionBlocksRoom() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("101"), d, d.plusDays(2),
                "OPTION", Instant.now().plusSeconds(86400));
        getJson(s.token(), url(s, d, d.plusDays(2), 1)).andExpect(status().isOk())
                .andExpect(jsonPath("$.rooms.length()").value(1))
                .andExpect(jsonPath("$.rooms[0].name").value("102"));
    }

    @Test
    void optionOnlyRoomsAreListedApart() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2", "103:2");
        LocalDate d = today();
        Instant expiry = Instant.now().plusSeconds(86400);
        testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("101"), d, d.plusDays(1),
                "OPTION", expiry);
        // An option and a real booking in the same span: really taken.
        testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("102"), d, d.plusDays(1),
                "OPTION", expiry);
        testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("102"), d.plusDays(1),
                d.plusDays(2), "CONFIRMED", null);
        getJson(s.token(), url(s, d, d.plusDays(2), 1)).andExpect(status().isOk())
                .andExpect(jsonPath("$.rooms.length()").value(1))
                .andExpect(jsonPath("$.optionRoomIds.length()").value(1))
                .andExpect(jsonPath("$.optionRoomIds[0]").value(r.get("101").toString()));
    }

    @Test
    void halfOpenRange() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("101"), d, d.plusDays(3),
                "CONFIRMED", null);
        getJson(s.token(), url(s, d.plusDays(3), d.plusDays(5), 1)).andExpect(status().isOk())
                .andExpect(jsonPath("$.rooms.length()").value(1));
    }

    @Test
    void partialOverlapExcludes() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        testDb().insertStay(s.pensionId(), testDb().insertBooking(s.pensionId()), r.get("101"), d.plusDays(2),
                d.plusDays(4), "CONFIRMED", null);
        getJson(s.token(), url(s, d, d.plusDays(3), 1)).andExpect(status().isOk())
                .andExpect(jsonPath("$.rooms.length()").value(0));
    }

    @Test
    void invalidDatesRejected() throws Exception {
        Setup s = newPension();
        LocalDate d = today();
        getJson(s.token(), url(s, d, d, 1)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DATES"));
    }

    @Test
    void guestsOutOfRangeRejected() throws Exception {
        Setup s = newPension();
        LocalDate d = today();
        getJson(s.token(), url(s, d, d.plusDays(1), 0)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        getJson(s.token(), url(s, d, d.plusDays(1), 51)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void nightsReturned() throws Exception {
        Setup s = newPension();
        rooms(s, "101:2");
        LocalDate d = today();
        getJson(s.token(), url(s, d, d.plusDays(3), 1)).andExpect(status().isOk())
                .andExpect(jsonPath("$.nights").value(3));
    }

    @Test
    void viewerAllowed() throws Exception {
        Setup s = newPension();
        LocalDate d = today();
        getJson(memberToken(s.pensionId(), "VIEWER"), url(s, d, d.plusDays(1), 1)).andExpect(status().isOk());
    }
}
