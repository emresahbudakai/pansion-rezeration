package com.pansiyonapp.booking;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.pansiyonapp.ApiTestBase;

class OccupancyTest extends ApiTestBase {

    private String url(Setup s, String query) {
        return "/api/pensions/" + s.pensionId() + "/occupancy" + query;
    }

    private UUID stay(Setup s, UUID booking, UUID room, LocalDate in, LocalDate out) {
        return testDb().insertStay(s.pensionId(), booking, room, in, out, "CONFIRMED", null);
    }

    @Test
    void weekShowsOverlappingStays() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        UUID guest = insertGuest(s, "Fatma Yilmaz", "+905321234567");
        UUID booking = testDb().insertBooking(s.pensionId(), guest, s.ownerId());
        UUID a = stay(s, booking, r.get("101"), d.minusDays(2), d.plusDays(1));
        UUID b = stay(s, booking, r.get("101"), d.plusDays(3), d.plusDays(5));
        stay(s, booking, r.get("101"), d.plusDays(9), d.plusDays(10));

        getJson(s.token(), url(s, "?from=" + d + "&days=7")).andExpect(status().isOk())
                .andExpect(jsonPath("$.from").value(d.toString()))
                .andExpect(jsonPath("$.to").value(d.plusDays(7).toString()))
                .andExpect(jsonPath("$.stays.length()").value(2))
                .andExpect(jsonPath("$.stays[?(@.stayId=='" + a + "')].guestName").value("Fatma Yilmaz"))
                .andExpect(jsonPath("$.stays[?(@.stayId=='" + b + "')].roomId").value(r.get("101").toString()))
                .andExpect(jsonPath("$.stays[?(@.stayId=='" + a + "')].bookingId").value(booking.toString()));
    }

    @Test
    void cancelledAndArchivedHidden() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2");
        LocalDate d = today();
        UUID booking = testDb().insertBooking(s.pensionId());
        testDb().insertCancelledStay(s.pensionId(), booking, r.get("101"), d, d.plusDays(2), "CANCELLED", "CONFIRMED");
        // archive 102 (only past stay, then archive)
        stay(s, booking, r.get("102"), d.minusDays(5), d.minusDays(4));
        postJson(s.token(), "/api/pensions/" + s.pensionId() + "/rooms/" + r.get("102") + "/archive", "")
                .andExpect(status().is2xxSuccessful());
        // an archived room's stay inside the window
        jdbc.update("update stay set check_in = ?, check_out = ? where room_id = ?",
                java.sql.Date.valueOf(d.plusDays(1)), java.sql.Date.valueOf(d.plusDays(2)), r.get("102"));

        getJson(s.token(), url(s, "?from=" + d)).andExpect(status().isOk())
                .andExpect(jsonPath("$.stays.length()").value(0));
    }

    @Test
    void checkoutDayNotIncluded() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2");
        LocalDate d = today();
        stay(s, testDb().insertBooking(s.pensionId()), r.get("101"), d.minusDays(3), d);

        getJson(s.token(), url(s, "?from=" + d)).andExpect(status().isOk())
                .andExpect(jsonPath("$.stays.length()").value(0));
    }

    @Test
    void daysOutOfRangeRejected() throws Exception {
        Setup s = newPension();
        LocalDate d = today();
        getJson(s.token(), url(s, "?from=" + d + "&days=0")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        getJson(s.token(), url(s, "?from=" + d + "&days=32")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }
}
