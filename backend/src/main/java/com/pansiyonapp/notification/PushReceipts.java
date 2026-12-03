package com.pansiyonapp.notification;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import com.pansiyonapp.scheduler.MinuteStep;

/**
 * Asks Expo once for the receipts of tickets older than 15 minutes (at most 1000), removes tokens that turned out
 * to be unregistered, then forgets the asked tickets. No transaction is open during the HTTP call; if it fails
 * the tickets stay and are asked again next minute.
 */
@Component
public class PushReceipts implements MinuteStep {

    static final Duration MIN_AGE = Duration.ofMinutes(15);
    static final int LIMIT = 1000;

    private record Ticket(String id, String token) {
    }

    private final PushSender sender;
    private final DeviceTokenRepository devices;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    public PushReceipts(PushSender sender, DeviceTokenRepository devices, JdbcTemplate jdbc,
            TransactionTemplate tx) {
        this.sender = sender;
        this.devices = devices;
        this.jdbc = jdbc;
        this.tx = tx;
    }

    @Override
    public void run(Instant now) {
        List<Ticket> tickets = jdbc.query(
                "select id, expo_token from push_ticket where created_at <= ? order by created_at limit ?",
                (rs, i) -> new Ticket(rs.getString(1), rs.getString(2)),
                Timestamp.from(now.minus(MIN_AGE)), LIMIT);
        if (tickets.isEmpty()) {
            return;
        }
        Map<String, String> errors = sender.receiptErrors(tickets.stream().map(Ticket::id).toList());
        tx.executeWithoutResult(status -> {
            tickets.stream()
                    .filter(t -> PushDispatcher.DEVICE_NOT_REGISTERED.equals(errors.get(t.id())))
                    .forEach(t -> devices.deleteByExpoToken(t.token()));
            jdbc.batchUpdate("delete from push_ticket where id = ?", tickets, tickets.size(),
                    (ps, t) -> ps.setString(1, t.id()));
        });
    }
}
