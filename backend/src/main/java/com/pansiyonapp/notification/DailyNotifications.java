package com.pansiyonapp.notification;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import com.pansiyonapp.notification.NotificationQueries.StayLine;
import com.pansiyonapp.notification.NotificationTexts.Text;
import com.pansiyonapp.scheduler.MinuteStep;

/**
 * Morning (today's arrivals), evening (tomorrow's departures) and unpaid (tomorrow's departures without payment)
 * notifications, once per pension per local day, at or after the pension's own times. The day is claimed in
 * notification_log before sending, also when there is nothing to send, and a failed send is not retried. A
 * missed notification is sent later the same day, never on the next day.
 */
@Component
public class DailyNotifications implements MinuteStep {

    static final String MORNING = "MORNING";
    static final String EVENING = "EVENING";
    static final String UNPAID = "UNPAID";

    private static final Logger log = LoggerFactory.getLogger(DailyNotifications.class);

    private record PensionRow(UUID id, String name, String timezone, LocalTime morning, LocalTime evening) {
    }

    private record Batch(String kind, List<PushMessage> messages) {
    }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final NotificationLog notificationLog;
    private final NotificationQueries queries;
    private final NotificationTexts texts;
    private final PushDispatcher dispatcher;

    public DailyNotifications(JdbcTemplate jdbc, TransactionTemplate tx, NotificationLog notificationLog,
            NotificationQueries queries, NotificationTexts texts, PushDispatcher dispatcher) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.notificationLog = notificationLog;
        this.queries = queries;
        this.texts = texts;
        this.dispatcher = dispatcher;
    }

    @Override
    public void run(Instant now) {
        List<PensionRow> pensions = jdbc.query(
                "select id, name, timezone, morning_time, evening_time from pension where deleted_at is null",
                (rs, i) -> new PensionRow(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getObject(4, LocalTime.class), rs.getObject(5, LocalTime.class)));
        for (PensionRow pension : pensions) {
            try {
                runFor(pension, now);
            } catch (RuntimeException e) {
                log.warn("daily notifications failed pension={} ({})", pension.id(), e.getClass().getName());
            }
        }
    }

    /**
     * Claims and builds in one transaction, sends after it has committed. Each kind is sent on its own, so a
     * failed send of one kind does not drop the others.
     */
    private void runFor(PensionRow pension, Instant now) {
        List<Batch> batches = tx.execute(status -> collect(pension, now));
        for (Batch batch : batches) {
            try {
                dispatcher.dispatch(pension.id(), batch.kind(), batch.messages());
            } catch (RuntimeException e) {
                log.warn("daily notification send failed pension={} kind={} ({})", pension.id(), batch.kind(),
                        e.getClass().getName());
            }
        }
    }

    private List<Batch> collect(PensionRow pension, Instant now) {
        LocalDateTime local = LocalDateTime.ofInstant(now, ZoneId.of(pension.timezone()));
        LocalDate today = local.toLocalDate();
        LocalTime time = local.toLocalTime();
        List<Batch> batches = new ArrayList<>();
        if (!time.isBefore(pension.morning())) {
            add(batches, pension, MORNING, today, () -> queries.arrivals(pension.id(), today),
                    lines -> texts.morning(pension.name(), lines), now);
        }
        if (!time.isBefore(pension.evening())) {
            LocalDate tomorrow = today.plusDays(1);
            add(batches, pension, EVENING, today, () -> queries.departures(pension.id(), tomorrow),
                    lines -> texts.evening(pension.name(), lines), now);
            add(batches, pension, UNPAID, today,
                    () -> queries.departures(pension.id(), tomorrow).stream().filter(l -> !l.paid()).toList(),
                    lines -> texts.unpaid(pension.name(), lines), now);
        }
        return batches;
    }

    private void add(List<Batch> batches, PensionRow pension, String kind, LocalDate day,
            Supplier<List<StayLine>> content, Function<List<StayLine>, Text> text,
            Instant now) {
        if (!notificationLog.claim(pension.id(), kind, day.toString(), now)) {
            return;
        }
        List<StayLine> lines = content.get();
        if (lines.isEmpty()) {
            return;
        }
        List<String> tokens = queries.recipientTokens(pension.id());
        if (tokens.isEmpty()) {
            return;
        }
        Text t = text.apply(lines);
        Map<String, String> data = Map.of("type", kind, "pensionId", pension.id().toString());
        batches.add(new Batch(kind, tokens.stream().map(to -> new PushMessage(to, t.title(), t.body(), data)).toList()));
    }
}
