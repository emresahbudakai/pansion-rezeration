package com.pansiyonapp.notification;

/** Outcome for one message; {@code error} is e.g. "DeviceNotRegistered" and null when {@code ok}. */
public record PushResult(String token, boolean ok, String ticketId, String error) {
}
