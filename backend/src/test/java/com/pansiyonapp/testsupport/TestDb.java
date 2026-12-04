package com.pansiyonapp.testsupport;

import java.sql.Date;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;

/** Plain-JDBC insert helpers for tests that need rows without going through the API. */
public class TestDb {

    private final JdbcTemplate jdbc;

    public TestDb(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public UUID insertUser() {
        return jdbc.queryForObject(
                "insert into app_user (name, email) values ('Test User', ?) returning id",
                UUID.class, "u-" + UUID.randomUUID() + "@test.local");
    }

    /** User whose identity provider gave no email (app_user.email is nullable). */
    public UUID insertUserWithoutEmail() {
        return jdbc.queryForObject("insert into app_user (name) values ('No Email') returning id", UUID.class);
    }

    public UUID insertPension() {
        return insertPension("Europe/Istanbul");
    }

    public UUID insertPension(String timezone) {
        return jdbc.queryForObject(
                "insert into pension (name, country_code, timezone) values (?, 'TR', ?) returning id",
                UUID.class, "Pension " + UUID.randomUUID(), timezone);
    }

    public UUID insertMembership(UUID pensionId, UUID userId, String role, boolean notifications) {
        return jdbc.queryForObject(
                "insert into membership (pension_id, user_id, role, notifications_enabled) "
                        + "values (?, ?, ?, ?) returning id",
                UUID.class, pensionId, userId, role, notifications);
    }

    /** Device with platform ANDROID. */
    public UUID insertDevice(UUID userId, String expoToken) {
        return jdbc.queryForObject(
                "insert into device_token (user_id, expo_token, platform) values (?, ?, 'ANDROID') returning id",
                UUID.class, userId, expoToken);
    }

    /** Inserts a room into the pension's default group, creating that group on first use. */
    public UUID insertRoom(UUID pensionId, String name) {
        UUID groupId = jdbc.query(
                "select id from room_group where pension_id = ? and is_default",
                rs -> rs.next() ? rs.getObject(1, UUID.class) : null, pensionId);
        if (groupId == null) {
            groupId = jdbc.queryForObject(
                    "insert into room_group (pension_id, name, is_default) values (?, 'Odalar', true) returning id",
                    UUID.class, pensionId);
        }
        return jdbc.queryForObject(
                "insert into room (pension_id, group_id, name) values (?, ?, ?) returning id",
                UUID.class, pensionId, groupId, name);
    }

    /** Inserts a room into an existing group (use for pensions created through the API). */
    public UUID insertRoom(UUID pensionId, UUID groupId, String name) {
        return jdbc.queryForObject(
                "insert into room (pension_id, group_id, name) values (?, ?, ?) returning id",
                UUID.class, pensionId, groupId, name);
    }

    // The name_search expression below must stay consistent with TextFold.fold.
    public UUID insertGuest(UUID pensionId, String name, String phoneE164) {
        return jdbc.queryForObject(
                "insert into guest (pension_id, name, name_search, phone_e164) "
                        + "values (?, ?, lower(translate(?, 'ÇĞİIÖŞÜçğıöşü', 'cgiiosucgiosu')), ?) returning id",
                UUID.class, pensionId, name, name, phoneE164);
    }

    /** Booking whose contact guest and creator are freshly created. */
    public UUID insertBooking(UUID pensionId) {
        UUID guestId = insertGuest(pensionId, "Guest", "+90" + System.nanoTime());
        return insertBooking(pensionId, guestId, insertUser());
    }

    public UUID insertBooking(UUID pensionId, UUID contactGuestId, UUID createdBy) {
        return jdbc.queryForObject(
                "insert into booking (pension_id, contact_guest_id, created_by) values (?, ?, ?) returning id",
                UUID.class, pensionId, contactGuestId, createdBy);
    }

    /** Stay with guest_count 2. {@code optionExpiresAt} may be null unless status is OPTION. */
    public UUID insertStay(UUID pensionId, UUID bookingId, UUID roomId, LocalDate checkIn,
            LocalDate checkOut, String status, Instant optionExpiresAt) {
        return insertStay(pensionId, bookingId, roomId, checkIn, checkOut, 2, status, optionExpiresAt);
    }

    public UUID insertStay(UUID pensionId, UUID bookingId, UUID roomId, LocalDate checkIn,
            LocalDate checkOut, int guestCount, String status, Instant optionExpiresAt) {
        return jdbc.queryForObject("""
                insert into stay (pension_id, booking_id, room_id, check_in, check_out, guest_count,
                                  status, option_expires_at, updated_by)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?) returning id
                """, UUID.class, pensionId, bookingId, roomId, Date.valueOf(checkIn), Date.valueOf(checkOut),
                guestCount, status, optionExpiresAt == null ? null : java.sql.Timestamp.from(optionExpiresAt),
                insertUser());
    }

    /** Cancelled stay with guest_count 2; V2 requires both a cancel reason and the status before cancelling. */
    public UUID insertCancelledStay(UUID pensionId, UUID bookingId, UUID roomId, LocalDate checkIn,
            LocalDate checkOut, String reason, String before) {
        return jdbc.queryForObject("""
                insert into stay (pension_id, booking_id, room_id, check_in, check_out, guest_count,
                                  status, cancel_reason, status_before_cancel, updated_by)
                values (?, ?, ?, ?, ?, 2, 'CANCELLED', ?, ?, ?) returning id
                """, UUID.class, pensionId, bookingId, roomId, Date.valueOf(checkIn), Date.valueOf(checkOut),
                reason, before, insertUser());
    }
}
