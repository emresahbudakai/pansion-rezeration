package com.pansiyonapp.pension;

/**
 * PATCH body: null/absent = unchanged. {@code locationUrl} "" (or blank) clears it. Field rules are enforced
 * in {@link PensionService}; times are "HH:mm".
 */
public record UpdatePensionRequest(String name, String countryCode, String timezone, String locationUrl,
        String morningTime, String eveningTime, Boolean depositTracking) {
}
