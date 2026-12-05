package com.pansiyonapp.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import com.pansiyonapp.IntegrationTest;
import com.pansiyonapp.testsupport.FakePushSender;
import com.pansiyonapp.testsupport.MutableClock;
import com.pansiyonapp.testsupport.TestDb;

@ExtendWith(OutputCaptureExtension.class)
class PushDispatcherTest extends IntegrationTest {

    @Autowired PushDispatcher dispatcher;
    @Autowired PushReceipts receipts;
    @Autowired FakePushSender fake;
    @Autowired MutableClock clock;
    @Autowired JdbcTemplate jdbc;

    TestDb db;
    UUID pensionId;
    String tokenA;
    String tokenB;

    @BeforeEach
    void setUp() {
        fake.reset();
        db = new TestDb(jdbc);
        pensionId = db.insertPension();
        UUID user = db.insertUser();
        tokenA = "ExponentPushToken[" + UUID.randomUUID() + "]";
        tokenB = "ExponentPushToken[" + UUID.randomUUID() + "]";
        db.insertDevice(user, tokenA);
        db.insertDevice(user, tokenB);
    }

    private PushMessage msg(String to, String body) {
        return new PushMessage(to, "Title", body, Map.of("pensionId", pensionId.toString()));
    }

    private boolean deviceExists(String token) {
        return jdbc.queryForObject("select count(*) from device_token where expo_token = ?", Integer.class, token) > 0;
    }

    private boolean ticketExists(String id) {
        return jdbc.queryForObject("select count(*) from push_ticket where id = ?", Integer.class, id) > 0;
    }

    @Test
    void deviceNotRegisteredTokenDeleted() {
        fake.failFor(tokenA, "DeviceNotRegistered");
        dispatcher.dispatch(pensionId, "TEST", List.of(msg(tokenA, "x"), msg(tokenB, "x")));
        assertFalse(deviceExists(tokenA));
        assertTrue(deviceExists(tokenB));
    }

    @Test
    void okTicketsStored() {
        fake.failFor(tokenA, "DeviceNotRegistered");
        dispatcher.dispatch(pensionId, "TEST", List.of(msg(tokenA, "x"), msg(tokenB, "x")));
        assertTrue(ticketExists("ticket-" + tokenB));
        assertFalse(ticketExists("ticket-" + tokenA));
    }

    @Test
    void pushTicketCreatedAtUsesAppClock() {
        Instant fixed = Instant.parse("2026-12-06T10:00:00Z");
        clock.set(fixed);
        dispatcher.dispatch(pensionId, "TEST", List.of(msg(tokenA, "x")));
        assertEquals(Timestamp.from(fixed), jdbc.queryForObject(
                "select created_at from push_ticket where id = ?", Timestamp.class, "ticket-" + tokenA));
    }

    @Test
    void receiptErrorDeletesToken() {
        String ticket = "ticket-" + tokenA;
        insertTicket(ticket, tokenA, 16);
        fake.receiptError(ticket, "DeviceNotRegistered");

        receipts.run(clock.instant());

        assertFalse(deviceExists(tokenA));
        assertFalse(ticketExists(ticket));
    }

    @Test
    void youngTicketsNotChecked() {
        String ticket = "ticket-" + tokenA;
        insertTicket(ticket, tokenA, 5);
        fake.receiptError(ticket, "DeviceNotRegistered");

        receipts.run(clock.instant());

        assertTrue(deviceExists(tokenA));
        assertTrue(ticketExists(ticket));
    }

    @Test
    void logsNoTokensOrContent(CapturedOutput out) {
        fake.failFor(tokenA, "DeviceNotRegistered");
        dispatcher.dispatch(pensionId, "TEST_KIND", List.of(msg(tokenA, "secret-body-text"), msg(tokenB, "secret-body-text")));
        receipts.run(clock.instant());

        assertTrue(out.getAll().contains("push sent kind=TEST_KIND pension=" + pensionId + " messages=2 failed=1"));
        assertFalse(out.getAll().contains(tokenA));
        assertFalse(out.getAll().contains(tokenB));
        assertFalse(out.getAll().contains("secret-body-text"));
    }

    private void insertTicket(String id, String token, int minutesAgo) {
        jdbc.update("insert into push_ticket (id, expo_token, created_at) values (?, ?, ?)", id, token,
                Timestamp.from(clock.instant().minus(minutesAgo, ChronoUnit.MINUTES)));
    }
}
