package com.pansiyonapp.notification;

import java.util.List;
import java.util.Locale;

import org.springframework.context.MessageSource;
import org.springframework.stereotype.Component;

import com.pansiyonapp.common.RoomLabels;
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

    /** One "Oda 103 · Mustafa Uçar · 3 kişi" line per stay. */
    public Text morning(String pension, List<StayLine> lines) {
        List<String> items = lines.stream()
                .map(l -> msg("morning.line", RoomLabels.label(l.room()), l.guest(),
                        String.valueOf(l.guestCount())))
                .toList();
        return new Text(msg("morning.title", pension), join(items, "\n"));
    }

    /** "Oda 101, Oda 105" */
    public Text evening(String pension, List<StayLine> lines) {
        return new Text(msg("evening.title", pension), join(rooms(lines), ", "));
    }

    /** Lists every unpaid room, never truncated (spec 5.9). */
    public Text unpaid(String pension, List<StayLine> lines) {
        List<String> rooms = rooms(lines);
        String title = msg("unpaid.title", pension);
        String joined = rooms.size() < 2 ? String.join(", ", rooms)
                : String.join(", ", rooms.subList(0, rooms.size() - 1)) + " " + msg("list.and") + " "
                        + rooms.getLast();
        return new Text(title, msg("unpaid.body", joined));
    }

    /** "Oda 103, Oda 104 opsiyonu doldu: Mustafa Uçar. Son durum ne?" */
    public Text option(String pension, List<String> rooms, String guest) {
        List<String> labels = rooms.stream().map(RoomLabels::label).toList();
        return new Text(msg("option.title", pension), msg("option.body", join(labels, ", "), guest));
    }

    public Text test() {
        return new Text(msg("test.title"), msg("test.body"));
    }

    private static List<String> rooms(List<StayLine> lines) {
        return lines.stream().map(l -> RoomLabels.label(l.room())).toList();
    }

    /** At most {@link #MAX_ITEMS} items, then "ve N oda daha" (or "+N oda daha" on its own line). */
    private String join(List<String> items, String separator) {
        if (items.size() <= MAX_ITEMS) {
            return String.join(separator, items);
        }
        String more = String.valueOf(items.size() - MAX_ITEMS);
        String head = String.join(separator, items.subList(0, MAX_ITEMS));
        return "\n".equals(separator) ? head + "\n" + msg("list.moreLine", more)
                : head + " " + msg("list.more", more);
    }

    private String msg(String key, Object... args) {
        return messages.getMessage(key, args, LOCALE);
    }
}
