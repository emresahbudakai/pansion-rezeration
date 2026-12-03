package com.pansiyonapp.notification;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public final class DeviceDtos {

    private DeviceDtos() {
    }

    public record RegisterDeviceRequest(@NotBlank String expoToken, @NotNull DevicePlatform platform) {
    }

    public record UnregisterDeviceRequest(@NotBlank String expoToken) {
    }
}
