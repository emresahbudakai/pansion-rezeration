package com.pansiyonapp.notification;

import java.util.Map;

/** One notification for one device. Sent to Expo with {@code sound: "default"}. */
public record PushMessage(String to, String title, String body, Map<String, String> data) {
}
