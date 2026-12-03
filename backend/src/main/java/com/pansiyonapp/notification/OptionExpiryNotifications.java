package com.pansiyonapp.notification;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import com.pansiyonapp.notification.NotificationQueries.ExpiredOption;
import com.pansiyonapp.notification.NotificationTexts.Text;
import com.pansiyonapp.scheduler.MinuteStep;

/**
 * Tells a pension's members that an option has expired and is still undecided. Each stay is claimed in
 * notification_log by stay id and expiry time (an extended option is announced again at its new expiry), claimed
 * before sending, so a failed send is not retried. Rooms of one booking go into one message.
 */
@Component
public class OptionExpiryNotifications implements MinuteStep {

    static final String KIND = "OPTION_EXPIRED";

    private static final Logger log = LoggerFactory.getLogger(OptionExpiryNotifications.class);

    private record Batch(List<PushMessage> messages) {
    }

    private final TransactionTemplate tx;
    private final NotificationLog notificationLog;
    private final NotificationQueries queries;
    private final NotificationTexts texts;
    private final PushDispatcher dispatcher;

    public OptionExpiryNotifications(TransactionTemplate tx, NotificationLog notificationLog,
            NotificationQueries queries, NotificationTexts texts, PushDispatcher dispatcher) {
        this.tx = tx;
        this.notificationLog = notificationLog;
        this.queries = queries;
        this.texts = texts;
        this.dispatcher = dispatcher;
    }

    @Override
    public void run(Instant now) {
        Map<UUID, List<ExpiredOption>> byPension = new LinkedHashMap<>();
        for (ExpiredOption o : queries.expiredOptions(now)) {
            byPension.computeIfAbsent(o.pensionId(), k -> new ArrayList<>()).add(o);
        }
        byPension.forEach((pensionId, options) -> {
            try {
                runFor(pensionId, options, now);
            } catch (RuntimeException e) {
                log.warn("option expiry notifications failed pension={} ({})", pensionId, e.getClass().getName());
            }
        });
    }

    /** Claims and builds in one transaction, sends after it has committed; each group is sent on its own. */
    private void runFor(UUID pensionId, List<ExpiredOption> options, Instant now) {
        List<Batch> batches = tx.execute(status -> collect(pensionId, options, now));
        for (Batch batch : batches) {
            try {
                dispatcher.dispatch(pensionId, KIND, batch.messages());
            } catch (RuntimeException e) {
                log.warn("option expiry send failed pension={} kind={} ({})", pensionId, KIND,
                        e.getClass().getName());
            }
        }
    }

    private List<Batch> collect(UUID pensionId, List<ExpiredOption> options, Instant now) {
        Map<UUID, List<ExpiredOption>> byBooking = new LinkedHashMap<>();
        for (ExpiredOption o : options) {
            String refKey = o.stayId() + "@" + o.expiresAt().getEpochSecond();
            if (notificationLog.claim(pensionId, KIND, refKey, now)) {
                byBooking.computeIfAbsent(o.bookingId(), k -> new ArrayList<>()).add(o);
            }
        }
        List<Batch> batches = new ArrayList<>();
        if (byBooking.isEmpty()) {
            return batches;
        }
        List<String> tokens = queries.recipientTokens(pensionId);
        if (tokens.isEmpty()) {
            return batches;
        }
        for (List<ExpiredOption> group : byBooking.values()) {
            ExpiredOption first = group.getFirst();
            Text t = texts.option(first.pensionName(), group.stream().map(ExpiredOption::room).toList(),
                    first.guest());
            Map<String, String> data = Map.of("type", KIND, "pensionId", pensionId.toString(), "stayId",
                    first.stayId().toString());
            batches.add(new Batch(tokens.stream().map(to -> new PushMessage(to, t.title(), t.body(), data)).toList()));
        }
        return batches;
    }
}
