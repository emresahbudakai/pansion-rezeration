package com.pansiyonapp.testsupport;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import com.pansiyonapp.notification.PushMessage;
import com.pansiyonapp.notification.PushResult;
import com.pansiyonapp.notification.PushSendException;
import com.pansiyonapp.notification.PushSender;

/** In-memory {@link PushSender}. Shared by all tests, so call {@link #reset()} in {@code @BeforeEach}. */
public class FakePushSender implements PushSender {

    private final List<PushMessage> sent = new CopyOnWriteArrayList<>();
    private final Map<String, String> failures = new ConcurrentHashMap<>();
    private final Map<String, String> receiptErrors = new ConcurrentHashMap<>();
    private final List<UUID> throwing = new CopyOnWriteArrayList<>();
    private final List<String> throwingTypes = new CopyOnWriteArrayList<>();

    public void reset() {
        sent.clear();
        failures.clear();
        receiptErrors.clear();
        throwing.clear();
        throwingTypes.clear();
    }

    /** Messages sent so far whose {@code data.pensionId} is this pension. */
    public List<PushMessage> sentFor(UUID pensionId) {
        List<PushMessage> out = new ArrayList<>();
        for (PushMessage m : sent) {
            if (pensionId.toString().equals(pensionOf(m))) {
                out.add(m);
            }
        }
        return out;
    }

    /** Every message sent so far, whatever its data. */
    public List<PushMessage> all() {
        return List.copyOf(sent);
    }

    public void failFor(String token, String error) {
        failures.put(token, error);
    }

    public void throwForPension(UUID pensionId) {
        throwing.add(pensionId);
    }

    /** Throws for any send containing a message whose {@code data.type} is this type. */
    public void throwForType(String type) {
        throwingTypes.add(type);
    }

    public void receiptError(String ticketId, String error) {
        receiptErrors.put(ticketId, error);
    }

    @Override
    public List<PushResult> send(List<PushMessage> messages) {
        for (PushMessage m : messages) {
            for (UUID p : throwing) {
                if (p.toString().equals(pensionOf(m))) {
                    throw new PushSendException("fake failure");
                }
            }
            if (m.data() != null && throwingTypes.contains(m.data().get("type"))) {
                throw new PushSendException("fake failure");
            }
        }
        List<PushResult> results = new ArrayList<>();
        for (PushMessage m : messages) {
            sent.add(m);
            String error = failures.get(m.to());
            results.add(error != null ? new PushResult(m.to(), false, null, error)
                    : new PushResult(m.to(), true, "ticket-" + m.to(), null));
        }
        return results;
    }

    @Override
    public Map<String, String> receiptErrors(List<String> ticketIds) {
        Map<String, String> out = new LinkedHashMap<>();
        for (String id : ticketIds) {
            if (receiptErrors.containsKey(id)) {
                out.put(id, receiptErrors.get(id));
            }
        }
        return out;
    }

    private static String pensionOf(PushMessage m) {
        return m.data() == null ? null : m.data().get("pensionId");
    }
}
