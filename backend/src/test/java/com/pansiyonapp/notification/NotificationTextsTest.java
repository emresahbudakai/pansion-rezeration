package com.pansiyonapp.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import org.springframework.context.support.ResourceBundleMessageSource;

import com.pansiyonapp.notification.NotificationQueries.StayLine;

class NotificationTextsTest {

    private final NotificationTexts texts = new NotificationTexts(messageSource());

    private static ResourceBundleMessageSource messageSource() {
        ResourceBundleMessageSource source = new ResourceBundleMessageSource();
        source.setBasename("i18n/notifications");
        source.setDefaultEncoding("UTF-8");
        return source;
    }

    private static StayLine line(String room) {
        return new StayLine(room, "Guest", 2, false);
    }

    private static List<StayLine> rooms(String... names) {
        return List.of(names).stream().map(NotificationTextsTest::line).toList();
    }

    @Test
    void morningLines() {
        var text = texts.morning("Çamlık",
                List.of(new StayLine("103", "Mustafa Uçar", 3, false), new StayLine("105", "Ali K.", 2, true)));
        assertEquals("Oda 103 · Mustafa Uçar · 3 kişi\nOda 105 · Ali K. · 2 kişi", text.body());
    }

    @Test
    void eveningRooms() {
        var text = texts.evening("Çamlık", rooms("101", "105"));
        assertEquals("Çamlık: Yarın çıkacaklar", text.title());
        assertEquals("Oda 101, Oda 105", text.body());
    }

    @Test
    void unpaidJoinsWithVe() {
        assertEquals("Yarın çıkacak Oda 102 için ödeme alınmadı.",
                texts.unpaid("Çamlık", rooms("102")).body());
        assertEquals("Yarın çıkacak Oda 102 ve Oda 105 için ödeme alınmadı.",
                texts.unpaid("Çamlık", rooms("102", "105")).body());
        assertEquals("Yarın çıkacak Oda 101, Oda 102 ve Oda 105 için ödeme alınmadı.",
                texts.unpaid("Çamlık", rooms("101", "102", "105")).body());
        assertEquals("Çamlık: Ücret alınmadı", texts.unpaid("Çamlık", rooms("102")).title());
    }

    @Test
    void longListTruncated() {
        List<StayLine> eight = IntStream.rangeClosed(101, 108).mapToObj(i -> line(String.valueOf(i))).toList();
        assertEquals("Oda 101, Oda 102, Oda 103, Oda 104, Oda 105 ve 3 oda daha", texts.evening("Çamlık", eight).body());
        assertEquals("Oda 101 · Guest · 2 kişi\nOda 102 · Guest · 2 kişi\nOda 103 · Guest · 2 kişi\n"
                + "Oda 104 · Guest · 2 kişi\nOda 105 · Guest · 2 kişi\n+3 oda daha",
                texts.morning("Çamlık", eight).body());
    }

    @Test
    void unpaidListsAllRooms() {
        List<StayLine> eight = IntStream.rangeClosed(101, 108).mapToObj(i -> line(String.valueOf(i))).toList();
        assertEquals("Yarın çıkacak Oda 101, Oda 102, Oda 103, Oda 104, Oda 105, Oda 106, Oda 107 ve Oda 108 için ödeme alınmadı.",
                texts.unpaid("Çamlık", eight).body());
    }

    @Test
    void optionBody() {
        var text = texts.option("Çamlık", List.of("103", "104"), "Mustafa Uçar");
        assertEquals("Çamlık: Opsiyon doldu", text.title());
        assertEquals("Oda 103, Oda 104 opsiyonu doldu: Mustafa Uçar. Son durum ne?", text.body());
        assertEquals("Oda 103 opsiyonu doldu: Mustafa Uçar. Son durum ne?",
                texts.option("Çamlık", List.of("103"), "Mustafa Uçar").body());
    }

    @Test
    void titleHasPensionName() {
        assertEquals("Çamlık: Bugün gelecekler", texts.morning("Çamlık", rooms("101")).title());
    }
}
