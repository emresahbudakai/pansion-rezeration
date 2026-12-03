package com.pansiyonapp.notification;

import java.util.List;
import java.util.Map;

public interface PushSender {

    /**
     * @return one result per message, in message order
     * @throws PushSendException if the request failed entirely
     */
    List<PushResult> send(List<PushMessage> messages);

    /** @return only the failed receipts: ticket id to {@code details.error}. */
    Map<String, String> receiptErrors(List<String> ticketIds);
}
