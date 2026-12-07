package com.pansiyonapp.notification;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.common.ApiException;
import com.pansiyonapp.notification.DeviceDtos.TestPushResponse;
import com.pansiyonapp.notification.NotificationTexts.Text;

@Service
public class DeviceService {

    private static final Pattern EXPO_TOKEN = Pattern.compile("^Expo(nent)?PushToken\\[[^\\]]+\\]$");

    private static final Duration TEST_PUSH_INTERVAL = Duration.ofSeconds(30);

    private final DeviceTokenRepository devices;
    private final PushSender sender;
    private final NotificationTexts texts;
    private final Clock clock;
    /** When each user last asked for a test push; in memory, so it resets on restart (good enough for a rate limit). */
    private final Map<UUID, Instant> lastTestPush = new ConcurrentHashMap<>();

    public DeviceService(DeviceTokenRepository devices, PushSender sender, NotificationTexts texts, Clock clock) {
        this.devices = devices;
        this.sender = sender;
        this.texts = texts;
        this.clock = clock;
    }

    /** Adds the token, or refreshes it; a token seen under another user moves to this one. */
    @Transactional
    public void register(UUID userId, String expoToken, DevicePlatform platform) {
        if (!EXPO_TOKEN.matcher(expoToken).matches()) {
            throw new ApiException(400, "INVALID_PUSH_TOKEN");
        }
        devices.upsert(userId, expoToken, platform.name(), clock.instant());
    }

    /** Removes only the caller's own token; anything else is a silent no-op. */
    @Transactional
    public void unregister(UUID userId, String expoToken) {
        devices.deleteByExpoTokenAndUserId(expoToken, userId);
    }

    /**
     * Sends a test notification to every device of the user; nothing is written to notification_log.
     * Errors: 409 NO_DEVICE, 429 TOO_MANY_REQUESTS (once per 30 seconds), 503 PUSH_UNAVAILABLE (Expo unreachable).
     */
    public TestPushResponse sendTest(UUID userId) {
        List<PushMessage> messages = devices.findByUserId(userId).stream().map(DeviceToken::getExpoToken)
                .map(to -> message(to)).toList();
        if (messages.isEmpty()) {
            throw new ApiException(409, "NO_DEVICE");
        }
        Instant now = clock.instant();
        boolean[] allowed = { false };
        lastTestPush.compute(userId, (id, last) -> {
            allowed[0] = last == null || !now.isBefore(last.plus(TEST_PUSH_INTERVAL));
            return allowed[0] ? now : last;
        });
        if (!allowed[0]) {
            throw new ApiException(429, "TOO_MANY_REQUESTS");
        }
        List<PushResult> results;
        try {
            results = sender.send(messages);
        } catch (PushSendException e) {
            throw new ApiException(503, "PUSH_UNAVAILABLE");
        }
        int sent = (int) results.stream().filter(PushResult::ok).count();
        String error = results.stream().filter(r -> !r.ok()).map(PushResult::error).findFirst().orElse(null);
        return new TestPushResponse(sent, results.size() - sent, error);
    }

    private PushMessage message(String to) {
        Text t = texts.test();
        return new PushMessage(to, t.title(), t.body(), Map.of("type", "TEST"));
    }
}
