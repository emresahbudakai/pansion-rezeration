package com.pansiyonapp.common;

import java.text.Normalizer;
import java.util.Locale;

/**
 * Folds text for Turkish-insensitive search. Must stay consistent with the SQL that fills
 * {@code guest.name_search} (V2 migration).
 */
public final class TextFold {

    private static final Locale TR = Locale.forLanguageTag("tr");

    private TextFold() {}

    public static String fold(String s) {
        if (s == null) {
            return "";
        }
        String lower = s.toLowerCase(TR)
                .replace('ç', 'c').replace('ğ', 'g').replace('ı', 'i')
                .replace('ö', 'o').replace('ş', 's').replace('ü', 'u');
        String stripped = Normalizer.normalize(lower, Normalizer.Form.NFD).replaceAll("[̀-ͯ]+", "");
        return stripped.trim().replaceAll("[ \t\r\n\f]+", " ");
    }
}
