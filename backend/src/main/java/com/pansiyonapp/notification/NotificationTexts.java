package com.pansiyonapp.notification;

import java.util.List;
import java.util.Locale;

import org.springframework.context.MessageSource;
import org.springframework.stereotype.Component;

import com.pansiyonapp.notification.NotificationQueries.StayLine;

/** Titles and bodies of the daily notifications, from {@code i18n/notifications.properties}. */
@Component
public class NotificationTexts {

    static final Locale LOCALE = Locale.forLanguageTag("tr");
    static final int MAX_ITEMS = 5;

    public record Text(String title, String body) {
    }

    private final MessageSource messages;

    public NotificationTexts(MessageSource messages) {
        this.messages = messages;
    }

    /** "103 Mustafa Uçar, 3 kişi; 105 Ali K., 2 kişi" */
    public Text morning(String pension, List<StayLine> lines) {
        List<String> items = lines.stream()
                .map(l -> msg("morning.line", l.room(), l.guest(), String.valueOf(l.guestCount()))).toList();
        return new Text(msg("morning.title", pension), join(items, "; "));
    }

    /** "101, 105" */
    public Text evening(String pension, List<StayLine> lines) {
        return new Text(msg("evening.title", pension), join(rooms(lines), ", "));
    }

    /** "Yarın çıkacak 101, 102 ve 105 numaralı odalardan ödeme alınmadı." */
    public Text unpaid(String pension, List<StayLine> lines) {
        List<String> rooms = rooms(lines);
        String title = msg("unpaid.title", pension);
        if (rooms.size() > MAX_ITEMS) {
            return new Text(title, msg("unpaid.bodyMany", join(rooms, ", ")));
        }
        String joined = rooms.size() < 2 ? String.join(", ", rooms)
                : String.join(", ", rooms.subList(0, rooms.size() - 1)) + " " + msg("list.and") + " "
                        + rooms.getLast();
        return new Text(title, msg("unpaid.body", joined));
    }

    /** "103, 104 opsiyonu doldu: Mustafa Uçar. Son durum ne?" */
    public Text option(String pension, List<String> rooms, String guest) {
        return new Text(msg("option.title", pension), msg("option.body", join(rooms, ", "), guest));
    }

    private static List<String> rooms(List<StayLine> lines) {
        return lines.stream().map(StayLine::room).toList();
    }

    /** At most {@link #MAX_ITEMS} items, then "ve N oda daha". */
    private String join(List<String> items, String separator) {
        if (items.size() <= MAX_ITEMS) {
            return String.join(separator, items);
        }
        return String.join(separator, items.subList(0, MAX_ITEMS)) + " "
                + msg("list.more", String.valueOf(items.size() - MAX_ITEMS));
    }

    private String msg(String key, Object... args) {
        return messages.getMessage(key, args, LOCALE);
    }
}
