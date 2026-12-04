package com.pansiyonapp.pension;

import java.time.format.DateTimeFormatter;
import java.util.UUID;

import org.jspecify.annotations.Nullable;

import com.pansiyonapp.team.Role;

/** {@code morningTime}/{@code eveningTime} are "HH:mm" strings. */
public record PensionDto(UUID id, String name, String countryCode, String timezone, @Nullable String locationUrl,
        String morningTime, String eveningTime, boolean depositTracking, Role myRole) {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    static PensionDto of(Pension p, Role myRole) {
        return new PensionDto(p.getId(), p.getName(), p.getCountryCode(), p.getTimezone(), p.getLocationUrl(),
                HH_MM.format(p.getMorningTime()), HH_MM.format(p.getEveningTime()), p.isDepositTracking(), myRole);
    }
}
