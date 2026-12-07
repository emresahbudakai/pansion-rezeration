package com.pansiyonapp.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.pansiyonapp.ApiTestBase;
import com.pansiyonapp.testsupport.FakePushSender;

class OptionExpiryNotificationsTest extends ApiTestBase {

    @Autowired OptionExpiryNotifications step;
    @Autowired FakePushSender fake;

    Setup s;
    Map<String, UUID> rooms;
    String deviceToken;
    LocalDate day;
    /** The option expiry used by most tests: an hour from now, whole seconds. */
    Instant expiry;

    @BeforeEach
    void setUp() throws Exception {
        fake.reset();
        s = newPension();
        rooms = rooms(s, "103:2", "104:2");
        deviceToken = "ExponentPushToken[" + UUID.randomUUID() + "]";
        testDb().insertDevice(s.ownerId(), deviceToken);
        day = today().plusDays(5);
        expiry = clock.instant().plus(1, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS);
    }

    private UUID booking(String guest) {
        UUID guestId = insertGuest(s, guest, "+90" + System.nanoTime());
        return testDb().insertBooking(s.pensionId(), guestId, s.ownerId());
    }

    private UUID option(UUID booking, String room, Instant expires) {
        return testDb().insertStay(s.pensionId(), booking, rooms.get(room), day, day.plusDays(2), "OPTION", expires);
    }

    private UUID option(String room, String guest, Instant expires) {
        return option(booking(guest), room, expires);
    }

    private void tickAt(Instant at) {
        clock.set(at);
        step.run(clock.instant());
    }

    private List<PushMessage> sent() {
        return fake.sentFor(s.pensionId());
    }

    private String stayUrl(UUID stayId) {
        return "/api/pensions/" + s.pensionId() + "/stays/" + stayId;
    }

    @Test
    void sentAtExpiry() {
        UUID stay = option("103", "Mustafa Uçar", expiry);
        tickAt(expiry.minusSeconds(60));
        assertEquals(0, sent().size());
        tickAt(expiry);
        assertEquals(1, sent().size());
        PushMessage m = sent().get(0);
        assertEquals(deviceToken, m.to());
        assertEquals("P: Opsiyon doldu", m.title());
        assertEquals("Oda 103 opsiyonu doldu: Mustafa Uçar. Son durum ne?", m.body());
        assertEquals("OPTION_EXPIRED", m.data().get("type"));
        assertEquals(s.pensionId().toString(), m.data().get("pensionId"));
        assertEquals(stay.toString(), m.data().get("stayId"));
    }

    @Test
    void sameExpiryNotifiedOnce() {
        option("103", "Mustafa Uçar", expiry);
        tickAt(expiry);
        tickAt(expiry.plus(5, ChronoUnit.MINUTES));
        assertEquals(1, sent().size());
    }

    @Test
    void extendedOptionNotifiedAgain() throws Exception {
        UUID stay = option("103", "Mustafa Uçar", expiry);
        tickAt(expiry);
        assertEquals(1, sent().size());
        Instant second = expiry.plus(1, ChronoUnit.DAYS);
        postJson(tokenFor(s.ownerId()), stayUrl(stay) + "/option-expiry", "{\"optionExpiresAt\":\"" + second + "\"}")
                .andExpect(status().isOk());
        tickAt(second.minusSeconds(60));
        assertEquals(1, sent().size());
        tickAt(second);
        assertEquals(2, sent().size());
    }

    @Test
    void confirmedOrReleasedNotNotified() throws Exception {
        UUID confirmed = option("103", "Mustafa Uçar", expiry);
        UUID released = option("104", "Ali K.", expiry);
        postJson(s.token(), stayUrl(confirmed) + "/confirm", "{}").andExpect(status().isOk());
        postJson(s.token(), stayUrl(released) + "/cancel", "{\"reason\":\"OPTION_RELEASED\",\"scope\":\"STAY\"}")
                .andExpect(status().isOk());
        tickAt(expiry.plus(1, ChronoUnit.MINUTES));
        assertEquals(0, sent().size());
    }

    @Test
    void overriddenOptionNotNotified() throws Exception {
        option("103", "Mustafa Uçar", expiry);
        String request = """
                {"phone":"0532 123 45 67","name":"Ali","checkIn":"%s","checkOut":"%s","option":false,
                 "depositReceived":false,"overrideOptions":true,"rooms":[{"roomId":"%s","guestCount":2}]}
                """.formatted(day, day.plusDays(2), rooms.get("103"));
        postJson(s.token(), "/api/pensions/" + s.pensionId() + "/bookings", request)
                .andExpect(status().isCreated());
        tickAt(expiry.plus(1, ChronoUnit.MINUTES));
        assertEquals(0, sent().size());
    }

    @Test
    void multiRoomBookingGrouped() {
        UUID booking = booking("Mustafa Uçar");
        option(booking, "103", expiry);
        option(booking, "104", expiry);
        tickAt(expiry);
        assertEquals(1, sent().size());
        assertEquals("Oda 103, Oda 104 opsiyonu doldu: Mustafa Uçar. Son durum ne?", sent().get(0).body());
    }

    @Test
    void longExpiredSentAfterDowntime() {
        option("103", "Mustafa Uçar", clock.instant().minus(3, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS));
        step.run(clock.instant());
        step.run(clock.instant());
        assertEquals(1, sent().size());
        assertEquals("Oda 103 opsiyonu doldu: Mustafa Uçar. Son durum ne?", sent().get(0).body());
    }

    @Test
    void failedSendIsNotRetried() {
        option("103", "Mustafa Uçar", expiry);
        fake.throwForPension(s.pensionId());
        tickAt(expiry);
        assertEquals(0, sent().size());
        fake.reset();
        tickAt(expiry.plusSeconds(60));
        assertEquals(0, sent().size());
    }
}
