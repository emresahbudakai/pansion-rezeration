package com.pansiyonapp.pension;

import jakarta.validation.constraints.NotNull;

/** Field rules (trimmed name 1-80, ISO country, IANA timezone) are enforced in {@link PensionService}. */
public record CreatePensionRequest(@NotNull String name, @NotNull String countryCode, @NotNull String timezone) {
}
