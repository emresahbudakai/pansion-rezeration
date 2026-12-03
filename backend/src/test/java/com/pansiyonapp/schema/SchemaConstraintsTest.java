package com.pansiyonapp.schema;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.testsupport.TestDb;

class SchemaConstraintsTest extends IntegrationTest {

    private static final String SQLSTATE_EXCLUSION = "23P01";
    private static final String SQLSTATE_CHECK = "23514";
    private static final String SQLSTATE_UNIQUE = "23505";
    private static final String SQLSTATE_FK = "23503";

    @Autowired
    JdbcTemplate jdbc;

    TestDb db;
    UUID pensionId;
    UUID roomId;
    UUID bookingId;

    @BeforeEach
    void setUp() {
        db = new TestDb(jdbc);
        pensionId = db.insertPension();
        roomId = db.insertRoom(pensionId, "A1");
        bookingId = db.insertBooking(pensionId);
    }

    private static LocalDate dec(int day) {
        return LocalDate.of(2026, 12, day);
    }

    private UUID stay(UUID room, int in, int out, String status) {
        return db.insertStay(pensionId, bookingId, room, dec(in), dec(out), status, null);
    }

    private static String sqlState(Runnable insert) {
        try {
            insert.run();
        } catch (DataAccessException e) {
            Throwable root = e.getMostSpecificCause();
            if (root instanceof SQLException sql) {
                return sql.getSQLState();
            }
            throw e;
        }
        return null;
    }

    @Test
    void overlappingStaysInSameRoomRejected() {
        stay(roomId, 5, 8, "CONFIRMED");
        assertThat(sqlState(() -> stay(roomId, 7, 9, "CONFIRMED"))).isEqualTo(SQLSTATE_EXCLUSION);
    }

    @Test
    void checkoutDayCanBeNextCheckinDay() {
        stay(roomId, 5, 8, "CONFIRMED");
        assertThatCode(() -> stay(roomId, 8, 10, "CONFIRMED")).doesNotThrowAnyException();
    }

    @Test
    void cancelledStayDoesNotBlock() {
        db.insertCancelledStay(pensionId, bookingId, roomId, dec(5), dec(8), "CANCELLED", "CONFIRMED");
        assertThatCode(() -> stay(roomId, 5, 8, "CONFIRMED")).doesNotThrowAnyException();
    }

    @Test
    void expiredOptionStillBlocks() {
        db.insertStay(pensionId, bookingId, roomId, dec(5), dec(8), "OPTION",
                Instant.now().minus(1, ChronoUnit.DAYS));
        assertThat(sqlState(() -> stay(roomId, 6, 7, "CONFIRMED"))).isEqualTo(SQLSTATE_EXCLUSION);
    }

    @Test
    void differentRoomsSameDatesAllowed() {
        UUID other = db.insertRoom(pensionId, "A2");
        stay(roomId, 5, 8, "CONFIRMED");
        assertThatCode(() -> stay(other, 5, 8, "CONFIRMED")).doesNotThrowAnyException();
    }

    @Test
    void checkoutMustBeAfterCheckin() {
        assertThat(sqlState(() -> stay(roomId, 8, 8, "CONFIRMED"))).isEqualTo(SQLSTATE_CHECK);
    }

    @Test
    void optionRequiresExpiry() {
        assertThat(sqlState(() -> stay(roomId, 5, 8, "OPTION"))).isEqualTo(SQLSTATE_CHECK);
    }

    @Test
    void guestCountMustBePositive() {
        String state = sqlState(() -> jdbc.update("""
                insert into stay (pension_id, booking_id, room_id, check_in, check_out, guest_count, status, updated_by)
                values (?, ?, ?, ?, ?, 0, 'CONFIRMED', ?)
                """, pensionId, bookingId, roomId, java.sql.Date.valueOf(dec(5)), java.sql.Date.valueOf(dec(8)),
                db.insertUser()));
        assertThat(state).isEqualTo(SQLSTATE_CHECK);
    }

    @Test
    void roomNameUniquePerPensionCaseInsensitive() {
        db.insertRoom(pensionId, "A3");
        assertThat(sqlState(() -> db.insertRoom(pensionId, "a3"))).isEqualTo(SQLSTATE_UNIQUE);
        assertThatCode(() -> db.insertRoom(db.insertPension(), "A3")).doesNotThrowAnyException();
    }

    @Test
    void guestPhoneUniquePerPension() {
        db.insertGuest(pensionId, "Ali", "+905551110000");
        assertThat(sqlState(() -> db.insertGuest(pensionId, "Veli", "+905551110000"))).isEqualTo(SQLSTATE_UNIQUE);
        assertThatCode(() -> db.insertGuest(db.insertPension(), "Veli", "+905551110000"))
                .doesNotThrowAnyException();
    }

    private String insertRaw(String status, String reason, String before) {
        return sqlState(() -> jdbc.update("""
                insert into stay (pension_id, booking_id, room_id, check_in, check_out, guest_count,
                                  status, cancel_reason, status_before_cancel, updated_by)
                values (?, ?, ?, ?, ?, 2, ?, ?, ?, ?)
                """, pensionId, bookingId, roomId, java.sql.Date.valueOf(dec(5)), java.sql.Date.valueOf(dec(8)),
                status, reason, before, db.insertUser()));
    }

    @Test
    void cancelledRequiresReasonAndPreviousStatus() {
        assertThat(insertRaw("CANCELLED", null, "CONFIRMED")).isEqualTo(SQLSTATE_CHECK);
        assertThat(insertRaw("CANCELLED", "NO_SHOW", null)).isEqualTo(SQLSTATE_CHECK);
        assertThat(insertRaw("CANCELLED", "NO_SHOW", "CANCELLED")).isEqualTo(SQLSTATE_CHECK);
    }

    @Test
    void reasonOnlyWhenCancelled() {
        assertThat(insertRaw("CONFIRMED", "NO_SHOW", null)).isEqualTo(SQLSTATE_CHECK);
        assertThat(insertRaw("CONFIRMED", null, "CONFIRMED")).isEqualTo(SQLSTATE_CHECK);
    }

    @Test
    void stayRoomMustBelongToSamePension() {
        UUID otherRoom = db.insertRoom(db.insertPension(), "B1");
        assertThat(sqlState(() -> stay(otherRoom, 5, 8, "CONFIRMED"))).isEqualTo(SQLSTATE_FK);
    }

    @Test
    void stayBookingMustBelongToSamePension() {
        UUID otherBooking = db.insertBooking(db.insertPension());
        assertThat(sqlState(() -> db.insertStay(pensionId, otherBooking, roomId, dec(5), dec(8), "CONFIRMED", null)))
                .isEqualTo(SQLSTATE_FK);
    }

    @Test
    void bookingGuestMustBelongToSamePension() {
        UUID otherGuest = db.insertGuest(db.insertPension(), "Ali", "+905551119999");
        assertThat(sqlState(() -> db.insertBooking(pensionId, otherGuest, db.insertUser()))).isEqualTo(SQLSTATE_FK);
    }

    @Test
    void existingGuestNameSearchBackfilled() {
        assertThat(jdbc.queryForObject(
                "select lower(translate('ŞAHİN Işık', 'ÇĞİIÖŞÜçğıöşü', 'cgiiosucgiosu'))", String.class))
                .isEqualTo("sahin isik");
        UUID id = db.insertGuest(pensionId, "ŞAHİN Işık", "+905551118888");
        assertThat(jdbc.queryForObject("select name_search from guest where id = ?", String.class, id))
                .isEqualTo("sahin isik");
        assertThat(jdbc.queryForObject("""
                select is_nullable from information_schema.columns
                where table_name = 'guest' and column_name = 'name_search'
                """, String.class)).isEqualTo("NO");
    }

    @Test
    void devicePlatformUppercaseOnly() {
        UUID user = db.insertUser();
        assertThat(sqlState(() -> insertDevice(user, "ios"))).isEqualTo(SQLSTATE_CHECK);
        assertThatCode(() -> insertDevice(user, "IOS")).doesNotThrowAnyException();
    }

    private void insertDevice(UUID user, String platform) {
        jdbc.update("insert into device_token (user_id, expo_token, platform) values (?, ?, ?)",
                user, "ExponentPushToken[" + UUID.randomUUID() + "]", platform);
    }

    @Test
    void auditUserMayBeNull() {
        assertThatCode(() -> jdbc.update("""
                insert into audit_log (pension_id, user_id, entity_type, entity_id, action)
                values (?, null, 'STAY', ?, 'AUTO_CHECK_OUT')
                """, pensionId, UUID.randomUUID())).doesNotThrowAnyException();
    }

    private void insertNotification(String kind, String refKey) {
        jdbc.update("insert into notification_log (pension_id, kind, ref_key) values (?, ?, ?)",
                pensionId, kind, refKey);
    }

    @Test
    void notificationKindChecked() {
        assertThat(sqlState(() -> insertNotification("FOO", "2026-12-04"))).isEqualTo(SQLSTATE_CHECK);
        assertThatCode(() -> insertNotification("MORNING", "2026-12-04")).doesNotThrowAnyException();
    }

    @Test
    void notificationLogUniquePerKindAndRef() {
        insertNotification("MORNING", "2026-12-04");
        assertThat(sqlState(() -> insertNotification("MORNING", "2026-12-04"))).isEqualTo(SQLSTATE_UNIQUE);
        assertThatCode(() -> insertNotification("EVENING", "2026-12-04")).doesNotThrowAnyException();
    }

    @Test
    void onlyOneDefaultGroupPerPension() {
        // insertRoom already created the pension's default group
        assertThat(sqlState(() -> jdbc.update(
                "insert into room_group (pension_id, name, is_default) values (?, 'Ikinci', true)", pensionId)))
                .isEqualTo(SQLSTATE_UNIQUE);
        assertThatCode(() -> jdbc.update(
                "insert into room_group (pension_id, name, is_default) values (?, 'Ek', false)", pensionId))
                .doesNotThrowAnyException();
    }
}
