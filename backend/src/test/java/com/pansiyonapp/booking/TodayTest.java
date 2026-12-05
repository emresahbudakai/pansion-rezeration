package com.pansiyonapp.booking;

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

import com.pansiyonapp.ApiTestBase;

class TodayTest extends ApiTestBase {

    private String url(Setup s) {
        return "/api/pensions/" + s.pensionId() + "/today";
    }

    private UUID booking(Setup s) {
        UUID guest = insertGuest(s, "Fatma Yilmaz", "+905321234567");
        return testDb().insertBooking(s.pensionId(), guest, s.ownerId());
    }

    @Test
    void arrivalsTodayIncludeOptions() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2", "103:2", "104:2");
        LocalDate d = today();
        UUID b = booking(s);
        UUID confirmed = testDb().insertStay(s.pensionId(), b, r.get("101"), d, d.plusDays(2), "CONFIRMED", null);
        UUID option = testDb().insertStay(s.pensionId(), b, r.get("102"), d, d.plusDays(1), "OPTION",
                Instant.now().plus(5, ChronoUnit.HOURS));
        testDb().insertStay(s.pensionId(), b, r.get("103"), d, d.plusDays(1), "CHECKED_IN", null);
        testDb().insertCancelledStay(s.pensionId(), b, r.get("104"), d, d.plusDays(1), "CANCELLED", "CONFIRMED");

        getJson(s.token(), url(s)).andExpect(status().isOk())
                .andExpect(jsonPath("$.date").value(d.toString()))
                .andExpect(jsonPath("$.arrivals.length()").value(2))
                .andExpect(jsonPath("$.arrivals[0].stayId").value(confirmed.toString()))
                .andExpect(jsonPath("$.arrivals[0].roomName").value("101"))
                .andExpect(jsonPath("$.arrivals[0].guestName").value("Fatma Yilmaz"))
                .andExpect(jsonPath("$.arrivals[0].guestPhone").value("+905321234567"))
                .andExpect(jsonPath("$.arrivals[0].nights").value(2))
                .andExpect(jsonPath("$.arrivals[0].status").value("CONFIRMED"))
                .andExpect(jsonPath("$.arrivals[1].stayId").value(option.toString()))
                .andExpect(jsonPath("$.arrivals[1].status").value("OPTION"))
                .andExpect(jsonPath("$.arrivals[1].optionExpiresAt").isNotEmpty())
                .andExpect(jsonPath("$.attention.expiredOptions.length()").value(0));
    }

    @Test
    void departuresUnpaidFirst() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "105:2", "106:2");
        LocalDate d = today();
        UUID b = booking(s);
        UUID paid = testDb().insertStay(s.pensionId(), b, r.get("101"), d.minusDays(1), d.plusDays(1), "CHECKED_IN",
                null);
        UUID unpaid = testDb().insertStay(s.pensionId(), b, r.get("105"), d.minusDays(1), d.plusDays(1),
                "CHECKED_IN", null);
        testDb().insertStay(s.pensionId(), b, r.get("106"), d.minusDays(1), d.plusDays(2), "CHECKED_IN",
                null);
        jdbc.update("update stay set payment_received = true where id = ?", paid);

        getJson(s.token(), url(s)).andExpect(status().isOk())
                .andExpect(jsonPath("$.departuresTomorrow.length()").value(2))
                .andExpect(jsonPath("$.departuresTomorrow[0].stayId").value(unpaid.toString()))
                .andExpect(jsonPath("$.departuresTomorrow[0].paymentReceived").value(false))
                .andExpect(jsonPath("$.departuresTomorrow[1].stayId").value(paid.toString()))
                .andExpect(jsonPath("$.departuresTomorrow[1].paymentReceived").value(true));
    }

    @Test
    void overdueAndExpiredInAttention() throws Exception {
        Setup s = newPension();
        Map<String, UUID> r = rooms(s, "101:2", "102:2", "103:2");
        LocalDate d = today();
        UUID b = booking(s);
        UUID overdue = testDb().insertStay(s.pensionId(), b, r.get("101"), d.minusDays(1), d.plusDays(1),
                "CONFIRMED", null);
        UUID expired = testDb().insertStay(s.pensionId(), b, r.get("102"), d.plusDays(3), d.plusDays(4), "OPTION",
                Instant.now().minus(1, ChronoUnit.HOURS));
        testDb().insertStay(s.pensionId(), b, r.get("103"), d.plusDays(3), d.plusDays(4), "OPTION",
                Instant.now().plus(3, ChronoUnit.HOURS));

        getJson(s.token(), url(s)).andExpect(status().isOk())
                .andExpect(jsonPath("$.attention.overdueArrivals.length()").value(1))
                .andExpect(jsonPath("$.attention.overdueArrivals[0].stayId").value(overdue.toString()))
                .andExpect(jsonPath("$.attention.expiredOptions.length()").value(1))
                .andExpect(jsonPath("$.attention.expiredOptions[0].stayId").value(expired.toString()))
                .andExpect(jsonPath("$.arrivals.length()").value(0));
    }

    @Test
    void dayFollowsPensionTimezone() throws Exception {
        Setup s = newPension();
        LocalDate utcTomorrow = LocalDate.now(ZoneOffset.UTC).plusDays(1);
        setUtc(utcTomorrow, LocalTime.of(22, 30));

        getJson(s.token(), url(s)).andExpect(status().isOk())
                .andExpect(jsonPath("$.date").value(utcTomorrow.plusDays(1).toString()));
    }

    @Test
    void emptyListsWhenNothing() throws Exception {
        Setup s = newPension();

        getJson(s.token(), url(s)).andExpect(status().isOk())
                .andExpect(jsonPath("$.arrivals").isEmpty())
                .andExpect(jsonPath("$.departuresTomorrow").isEmpty())
                .andExpect(jsonPath("$.attention.overdueArrivals").isEmpty())
                .andExpect(jsonPath("$.attention.expiredOptions").isEmpty());
    }

    @Test
    void todayOtherPensionIs404() throws Exception {
        Setup s = newPension();
        getJson(tokenFor(newUser()), url(s)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void todayViewerCanRead() throws Exception {
        Setup s = newPension();
        getJson(memberToken(s.pensionId(), "VIEWER"), url(s)).andExpect(status().isOk())
                .andExpect(jsonPath("$.date").value(today().toString()));
    }
}
