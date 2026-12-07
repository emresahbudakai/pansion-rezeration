package com.pansiyonapp.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.testsupport.FakePushSender;
import com.pansiyonapp.testsupport.TestDb;

/** Changing the notification time must let the same day's notification go out again at the new time. */
class NotificationTimeChangeTest extends IntegrationTest {

    private static final ZoneId IST = ZoneId.of("Europe/Istanbul");

    @Autowired DailyNotifications daily;
    @Autowired FakePushSender fake;
    @Autowired JdbcTemplate jdbc;

    TestDb db;
    UUID pensionId;
    String ownerToken;

    @BeforeEach
    void setUp() {
        fake.reset();
        db = new TestDb(jdbc);
        pensionId = db.insertPension("Europe/Istanbul");
        UUID owner = db.insertUser();
        db.insertMembership(pensionId, owner, "OWNER", true);
        db.insertDevice(owner, "ExponentPushToken[" + UUID.randomUUID() + "]");
        ownerToken = tokenFor(owner);
    }

    private void at(String isoUtc) {
        clock.set(Instant.parse(isoUtc));
    }

    private void arrivalOn(LocalDate day) {
        UUID room = db.insertRoom(pensionId, "103");
        UUID guest = db.insertGuest(pensionId, "Mustafa Uçar", "+90" + System.nanoTime());
        UUID booking = db.insertBooking(pensionId, guest, db.insertUser());
        db.insertStay(pensionId, booking, room, day, day.plusDays(2), 2, "CONFIRMED", null);
    }

    private void setTimes(String json) throws Exception {
        mvc.perform(patch("/api/pensions/" + pensionId).header("Authorization", "Bearer " + ownerToken)
                .contentType(MediaType.APPLICATION_JSON).content(json)).andExpect(status().isOk());
    }

    private List<String> claimedDays(String kind) {
        return jdbc.queryForList("select ref_key from notification_log where pension_id = ? and kind = ?",
                String.class, pensionId, kind);
    }

    private long morningCount() {
        return fake.sentFor(pensionId).stream().filter(m -> "MORNING".equals(m.data().get("type"))).count();
    }

    @Test
    void movingMorningTimeLaterThanNowReleasesTodaysClaim() throws Exception {
        at("2026-12-07T11:40:00Z"); // Istanbul 14:40
        arrivalOn(LocalDate.of(2026, 12, 7));
        daily.run(clock.instant());
        assertEquals(1, morningCount());
        assertEquals(List.of("2026-12-07"), claimedDays("MORNING"));

        setTimes("{\"morningTime\":\"14:50\"}");
        assertEquals(List.of(), claimedDays("MORNING"));

        at("2026-12-07T11:49:00Z");
        daily.run(clock.instant());
        assertEquals(1, morningCount());
        at("2026-12-07T11:50:00Z");
        daily.run(clock.instant());
        assertEquals(2, morningCount());
    }

    @Test
    void movingMorningTimeEarlierKeepsClaim() throws Exception {
        at("2026-12-07T11:40:00Z");
        arrivalOn(LocalDate.of(2026, 12, 7));
        daily.run(clock.instant());
        setTimes("{\"morningTime\":\"09:00\"}");
        assertEquals(List.of("2026-12-07"), claimedDays("MORNING"));
        daily.run(clock.instant());
        assertEquals(1, morningCount());
    }

    @Test
    void movingEveningTimeLaterReleasesEveningAndUnpaid() throws Exception {
        at("2026-12-07T19:00:00Z"); // Istanbul 22:00
        daily.run(clock.instant());
        assertEquals(List.of("2026-12-07"), claimedDays("EVENING"));
        assertEquals(List.of("2026-12-07"), claimedDays("UNPAID"));
        setTimes("{\"eveningTime\":\"22:30\"}");
        assertEquals(List.of(), claimedDays("EVENING"));
        assertEquals(List.of(), claimedDays("UNPAID"));
        assertEquals(List.of("2026-12-07"), claimedDays("MORNING"));
    }

    @Test
    void releaseUsesPensionLocalDay() throws Exception {
        at("2026-12-07T21:30:00Z"); // Istanbul 8 December 00:30, UTC is still the 7th
        jdbc.update("insert into notification_log (pension_id, kind, ref_key) values (?, 'MORNING', '2026-12-07')",
                pensionId);
        setTimes("{\"morningTime\":\"00:00\"}");
        daily.run(clock.instant());
        assertEquals(List.of("2026-12-07", "2026-12-08"), claimedDays("MORNING").stream().sorted().toList());
        setTimes("{\"morningTime\":\"09:00\"}");
        assertEquals(List.of("2026-12-07"), claimedDays("MORNING"));
    }
}
