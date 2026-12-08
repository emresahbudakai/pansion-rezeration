package com.pansiyonapp.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.testsupport.FakePushSender;
import com.pansiyonapp.testsupport.TestDb;

class DailyNotificationsTest extends IntegrationTest {

    private static final ZoneId IST = ZoneId.of("Europe/Istanbul");

    @Autowired DailyNotifications daily;
    @Autowired FakePushSender fake;
    @Autowired JdbcTemplate jdbc;

    TestDb db;
    UUID pensionId;
    String ownerToken;
    /** The Istanbul day after the clock's current day, so set() never moves the clock backwards. */
    LocalDate day;

    @BeforeEach
    void setUp() {
        fake.reset();
        db = new TestDb(jdbc);
        pensionId = db.insertPension("Europe/Istanbul");
        UUID owner = db.insertUser();
        db.insertMembership(pensionId, owner, "OWNER", true);
        ownerToken = newToken();
        db.insertDevice(owner, ownerToken);
        day = clock.instant().atZone(IST).toLocalDate().plusDays(1);
    }

    private static String newToken() {
        return "ExponentPushToken[" + UUID.randomUUID() + "]";
    }

    private void tickAt(LocalDate d, String time) {
        clock.set(d.atTime(LocalTime.parse(time)).atZone(IST).toInstant());
        daily.run(clock.instant());
    }

    private UUID stay(UUID pension, String room, String guest, int count, LocalDate in, LocalDate out,
            String status) {
        UUID roomId = db.insertRoom(pension, room);
        UUID guestId = db.insertGuest(pension, guest, "+90" + System.nanoTime());
        UUID booking = db.insertBooking(pension, guestId, db.insertUser());
        Instant expiry = "OPTION".equals(status) ? in.plusDays(1).atStartOfDay(IST).toInstant() : null;
        return db.insertStay(pension, booking, roomId, in, out, count, status, expiry);
    }

    private void markPaid(UUID stayId) {
        jdbc.update("update stay set payment_received = true where id = ?", stayId);
    }

    private List<PushMessage> sent() {
        return fake.sentFor(pensionId);
    }

    private List<PushMessage> sentOfType(String type) {
        return sent().stream().filter(m -> type.equals(m.data().get("type"))).toList();
    }

    @Test
    void morningSentAtMorningTime() {
        stay(pensionId, "103", "Mustafa Uçar", 3, day, day.plusDays(2), "CONFIRMED");
        tickAt(day, "07:59");
        assertEquals(0, sent().size());
        tickAt(day, "08:00");
        assertEquals(1, sent().size());
        PushMessage m = sent().get(0);
        assertEquals("MORNING", m.data().get("type"));
        assertEquals(pensionId.toString(), m.data().get("pensionId"));
        assertEquals(ownerToken, m.to());
        assertEquals("Oda 103 · Mustafa Uçar · 3 kişi", m.body());
    }

    @Test
    void secondTickSendsNothing() {
        stay(pensionId, "103", "Mustafa Uçar", 3, day, day.plusDays(2), "CONFIRMED");
        tickAt(day, "08:00");
        tickAt(day, "08:00");
        assertEquals(1, sent().size());
    }

    @Test
    void noArrivalsSendsNothingAndStaysClaimed() {
        tickAt(day, "08:00");
        assertEquals(0, sent().size());
        stay(pensionId, "103", "Late Booker", 2, day, day.plusDays(1), "CONFIRMED");
        tickAt(day, "10:00");
        assertEquals(0, sent().size());
    }

    @Test
    void missedMorningSentLaterSameDay() {
        stay(pensionId, "103", "Mustafa Uçar", 3, day, day.plusDays(2), "OPTION");
        tickAt(day, "11:30");
        assertEquals(1, sentOfType("MORNING").size());
    }

    @Test
    void missedMorningNotSentNextDay() {
        stay(pensionId, "101", "Yesterday Guest", 2, day, day.plusDays(3), "CONFIRMED");
        stay(pensionId, "102", "Today Guest", 2, day.plusDays(1), day.plusDays(3), "CONFIRMED");
        tickAt(day.plusDays(1), "08:00");
        assertEquals(1, sent().size());
        assertEquals("Oda 102 · Today Guest · 2 kişi", sent().get(0).body());
    }

    @Test
    void eveningAndUnpaid() {
        markPaid(stay(pensionId, "101", "Paid Guest", 2, day.minusDays(1), day.plusDays(1), "CHECKED_IN"));
        stay(pensionId, "105", "Unpaid Guest", 2, day.minusDays(1), day.plusDays(1), "CONFIRMED");
        tickAt(day, "20:59");
        assertEquals(0, sent().size());
        tickAt(day, "21:00");
        List<PushMessage> evening = sentOfType("EVENING");
        List<PushMessage> unpaid = sentOfType("UNPAID");
        assertEquals(1, evening.size());
        assertEquals("Oda 101, Oda 105", evening.get(0).body());
        assertEquals(1, unpaid.size());
        assertEquals("Yarın çıkacak Oda 105 için ödeme alınmadı.", unpaid.get(0).body());
        assertEquals(2, sent().size());
        tickAt(day, "21:01");
        assertEquals(2, sent().size());
    }

    @Test
    void unpaidSkippedWhenAllPaid() {
        markPaid(stay(pensionId, "101", "Paid Guest", 2, day.minusDays(1), day.plusDays(1), "CHECKED_IN"));
        tickAt(day, "21:00");
        assertEquals(1, sentOfType("EVENING").size());
        assertEquals(0, sentOfType("UNPAID").size());
    }

    @Test
    void cancelledAndOtherPensionExcluded() {
        stay(pensionId, "103", "Kept Guest", 2, day, day.plusDays(2), "CONFIRMED");
        UUID room = db.insertRoom(pensionId, "104");
        db.insertCancelledStay(pensionId, db.insertBooking(pensionId), room, day, day.plusDays(2), "CANCELLED",
                "CONFIRMED");
        UUID other = db.insertPension("Europe/Istanbul");
        stay(other, "105", "Other Guest", 2, day, day.plusDays(2), "CONFIRMED");
        tickAt(day, "08:00");
        assertEquals(1, sent().size());
        assertEquals("Oda 103 · Kept Guest · 2 kişi", sent().get(0).body());
    }

    @Test
    void recipientsRespectSettings() {
        UUID muted = db.insertUser();
        db.insertMembership(pensionId, muted, "EDITOR", false);
        db.insertDevice(muted, newToken());
        UUID deleted = db.insertUser();
        db.insertMembership(pensionId, deleted, "EDITOR", true);
        db.insertDevice(deleted, newToken());
        jdbc.update("update app_user set deleted_at = now() where id = ?", deleted);
        UUID twoDevices = db.insertUser();
        db.insertMembership(pensionId, twoDevices, "VIEWER", true);
        String t1 = newToken();
        String t2 = newToken();
        db.insertDevice(twoDevices, t1);
        db.insertDevice(twoDevices, t2);
        stay(pensionId, "103", "Guest", 2, day, day.plusDays(1), "CONFIRMED");

        tickAt(day, "08:00");

        List<String> to = sent().stream().map(PushMessage::to).sorted().toList();
        assertEquals(List.of(ownerToken, t1, t2).stream().sorted().toList(), to);
    }

    @Test
    void customTimesUsed() {
        jdbc.update("update pension set morning_time = '06:30' where id = ?", pensionId);
        stay(pensionId, "103", "Early Guest", 2, day, day.plusDays(1), "CONFIRMED");
        tickAt(day, "06:29");
        assertEquals(0, sent().size());
        tickAt(day, "06:30");
        assertEquals(1, sentOfType("MORNING").size());
    }

    @Test
    void failureInOnePensionDoesNotStopOthers() {
        stay(pensionId, "103", "Guest A", 2, day, day.plusDays(1), "CONFIRMED");
        UUID b = db.insertPension("Europe/Istanbul");
        UUID ownerB = db.insertUser();
        db.insertMembership(b, ownerB, "OWNER", true);
        db.insertDevice(ownerB, newToken());
        stay(b, "201", "Guest B", 2, day, day.plusDays(1), "CONFIRMED");
        fake.throwForPension(pensionId);

        tickAt(day, "08:00");

        assertEquals(0, sent().size());
        assertEquals(1, fake.sentFor(b).size());
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from notification_log where pension_id = ? and kind = 'MORNING' and ref_key = ?",
                Integer.class, pensionId, day.toString()));

        fake.reset();
        tickAt(day, "08:01");
        assertEquals(0, sent().size());
    }

    @Test
    void failedKindDoesNotDropOtherKinds() {
        stay(pensionId, "103", "Arriving Guest", 2, day, day.plusDays(2), "CONFIRMED");
        stay(pensionId, "105", "Leaving Guest", 2, day.minusDays(1), day.plusDays(1), "CHECKED_IN");
        fake.throwForType("EVENING");

        tickAt(day, "21:00");

        assertEquals(1, sentOfType("MORNING").size());
        assertEquals(0, sentOfType("EVENING").size());
        assertEquals(1, sentOfType("UNPAID").size());
    }

    @Test
    void deletedPensionSkipped() {
        stay(pensionId, "103", "Guest", 2, day, day.plusDays(1), "CONFIRMED");
        jdbc.update("update pension set deleted_at = now() where id = ?", pensionId);
        tickAt(day, "08:00");
        assertEquals(0, sent().size());
    }
}
