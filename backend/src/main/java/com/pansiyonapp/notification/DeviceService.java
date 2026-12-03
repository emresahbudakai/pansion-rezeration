package com.pansiyonapp.notification;

import java.time.Clock;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pansiyonapp.common.ApiException;

@Service
public class DeviceService {

    private static final Pattern EXPO_TOKEN = Pattern.compile("^Expo(nent)?PushToken\\[[^\\]]+\\]$");

    private final DeviceTokenRepository devices;
    private final Clock clock;

    public DeviceService(DeviceTokenRepository devices, Clock clock) {
        this.devices = devices;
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
}
