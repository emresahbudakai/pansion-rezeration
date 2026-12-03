package com.pansiyonapp.notification;

import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sends first (no transaction open during the HTTP call), then records the outcome in a short transaction:
 * unregistered devices are deleted, accepted tickets are kept for the receipt check.
 */
@Component
public class PushDispatcher {

    static final String DEVICE_NOT_REGISTERED = "DeviceNotRegistered";

    private static final Logger log = LoggerFactory.getLogger(PushDispatcher.class);

    private final PushSender sender;
    private final DeviceTokenRepository devices;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    public PushDispatcher(PushSender sender, DeviceTokenRepository devices, JdbcTemplate jdbc,
            TransactionTemplate tx) {
        this.sender = sender;
        this.devices = devices;
        this.jdbc = jdbc;
        this.tx = tx;
    }

    /** @throws PushSendException when Expo could not be reached; the caller decides what to do. */
    public void dispatch(UUID pensionId, String kind, List<PushMessage> messages) {
        if (messages.isEmpty()) {
            return;
        }
        List<PushResult> results = sender.send(messages);
        List<String> dead = results.stream()
                .filter(r -> !r.ok() && DEVICE_NOT_REGISTERED.equals(r.error())).map(PushResult::token).toList();
        List<PushResult> accepted = results.stream().filter(r -> r.ok() && r.ticketId() != null).toList();
        long failed = results.stream().filter(r -> !r.ok()).count();
        tx.executeWithoutResult(status -> {
            dead.forEach(devices::deleteByExpoToken);
            if (!accepted.isEmpty()) {
                jdbc.batchUpdate(
                        "insert into push_ticket (id, expo_token) values (?, ?) on conflict (id) do nothing",
                        accepted, accepted.size(), (ps, r) -> {
                            ps.setString(1, r.ticketId());
                            ps.setString(2, r.token());
                        });
            }
        });
        log.info("push sent kind={} pension={} messages={} failed={}", kind, pensionId, messages.size(), failed);
    }
}
