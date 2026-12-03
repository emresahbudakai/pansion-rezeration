package com.pansiyonapp.notification;

import java.util.Locale;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum DevicePlatform {
    IOS, ANDROID;

    /** Case-insensitive; an unknown value fails deserialization (400). */
    @JsonCreator
    public static DevicePlatform of(String value) {
        return value == null ? null : valueOf(value.trim().toUpperCase(Locale.ROOT));
    }
}
