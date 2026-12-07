package com.pansiyonapp.common;

import java.util.regex.Pattern;

/** User-facing room label. The mobile app implements the identical rule. */
public final class RoomLabels {

    private static final Pattern CODE = Pattern
            .compile("^[A-Za-zÇĞİÖŞÜçğıöşü]?\\d+[A-Za-zÇĞİÖŞÜçğıöşü]?$");

    private RoomLabels() {}

    /** "101" becomes "Oda 101", "A3" becomes "Oda A3"; any other name is returned trimmed. */
    public static String label(String name) {
        String trimmed = name.trim();
        return CODE.matcher(trimmed).matches() ? "Oda " + trimmed : trimmed;
    }
}
