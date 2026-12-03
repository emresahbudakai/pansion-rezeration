package com.pansiyonapp.notification;

/** The push request failed as a whole (HTTP error, timeout, malformed answer). Never carries message content. */
public class PushSendException extends RuntimeException {

    public PushSendException(String message) {
        super(message);
    }
}
