package com.pansiyonapp.booking;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.pansiyonapp.ApiTestBase;

class AutoCheckoutTest extends ApiTestBase {

    @Autowired
    private AutoCheckout autoCheckout;

    @Autowired
    private StayQueries queries;

    private UUID stay(UUID pensionId, LocalDate in, LocalDate out, String status) {
        UUID room = testDb().insertRoom(pensionId, "R" + UUID.randomUUID().toString().substring(0, 8));
        UUID booking = testDb().insertBooking(pensionId);
        return testDb().insertStay(pensionId, booking, room, in, out, status, null);
    }

    private String status(UUID stayId) {
        return jdbc.queryForObject("select status from stay where id = ?", String.class, stayId);
    }

    private long version(UUID stayId) {
        return jdbc.queryForObject("select version from stay where id = ?", Long.class, stayId);
    }

    @Test
    void checkedInBecomesCheckedOutOnCheckoutDay() {
        UUID pension = testDb().insertPension();
        LocalDate t = today().plusDays(5);
        UUID id = stay(pension, t.minusDays(2), t.plusDays(1), "CHECKED_IN");
        long before = version(id);
        // Istanbul t+1 00:00 is UTC t 21:00.
        setUtc(t, LocalTime.of(21, 0));
        autoCheckout.checkOutDue(clock.instant());
        assertEquals("CHECKED_OUT", status(id));
        assertEquals(before + 1, version(id));
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from audit_log where entity_id = ? and action = 'AUTO_CHECK_OUT' and user_id is null"
                        + " and pension_id = ?", Integer.class, id, pension));
        // A second run changes nothing.
        autoCheckout.checkOutDue(clock.instant());
        assertEquals(before + 1, version(id));
    }

    @Test
    void usesPensionTimeZone() {
        UUID pension = testDb().insertPension();
        LocalDate d = today().plusDays(6);
        UUID id = stay(pension, d.minusDays(2), d, "CHECKED_IN");
        // Istanbul (d-1) 23:30 = UTC (d-1) 20:30; Istanbul d 01:30 = UTC (d-1) 22:30.
        Instant before = d.minusDays(1).atTime(20, 30).toInstant(ZoneOffset.UTC);
        Instant after = d.minusDays(1).atTime(22, 30).toInstant(ZoneOffset.UTC);
        autoCheckout.checkOutDue(before);
        assertEquals("CHECKED_IN", status(id));
        autoCheckout.checkOutDue(after);
        assertEquals("CHECKED_OUT", status(id));
    }

    @Test
    void otherStatusesUntouched() {
        UUID pension = testDb().insertPension();
        LocalDate d = today().minusDays(10);
        UUID confirmed = stay(pension, d.minusDays(2), d, "CONFIRMED");
        UUID option = jdbc.queryForObject("""
                insert into stay (pension_id, booking_id, room_id, check_in, check_out, guest_count, status,
                                  option_expires_at, updated_by)
                values (?, ?, ?, ?, ?, 2, 'OPTION', now(), ?) returning id
                """, UUID.class, pension, testDb().insertBooking(pension),
                testDb().insertRoom(pension, "O1"), java.sql.Date.valueOf(d.minusDays(2)), java.sql.Date.valueOf(d),
                newUser());
        autoCheckout.checkOutDue(clock.instant());
        assertEquals("CONFIRMED", status(confirmed));
        assertEquals("OPTION", status(option));
        assertEquals(0L, version(confirmed));
    }

    @Test
    void lastChangeStillShowsHuman() {
        UUID pension = testDb().insertPension();
        LocalDate t = today().plusDays(7);
        UUID id = stay(pension, t.minusDays(2), t.plusDays(1), "CHECKED_IN");
        UUID human = newUser();
        jdbc.update("update app_user set name = 'Baba Usta' where id = ?", human);
        jdbc.update("insert into audit_log (pension_id, user_id, entity_type, entity_id, action, created_at)"
                + " values (?, ?, 'stay', ?, 'CHECK_IN', now())", pension, human, id);
        setUtc(t, LocalTime.of(21, 0));
        autoCheckout.checkOutDue(clock.instant());
        assertEquals("CHECKED_OUT", status(id));
        assertEquals("Baba Usta", queries.lastChange(id).userName());
    }

    @Test
    void deletedPensionSkipped() {
        UUID pension = testDb().insertPension();
        LocalDate d = today().minusDays(3);
        UUID id = stay(pension, d.minusDays(2), d, "CHECKED_IN");
        jdbc.update("update pension set deleted_at = now() where id = ?", pension);
        autoCheckout.checkOutDue(clock.instant());
        assertEquals("CHECKED_IN", status(id));
        assertEquals(0, jdbc.queryForObject("select count(*) from audit_log where entity_id = ?", Integer.class, id));
    }
}
