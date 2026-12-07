package com.pansiyonapp.notification;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public final class DeviceDtos {

    private DeviceDtos() {
    }

    public record RegisterDeviceRequest(@NotBlank String expoToken, @NotNull DevicePlatform platform) {
    }

    public record UnregisterDeviceRequest(@NotBlank String expoToken) {
    }

    /** {@code error} is the Expo error code of the first failed ticket (e.g. InvalidCredentials), else null. */
    public record TestPushResponse(int sent, int failed, @Nullable String error) {
    }
}
