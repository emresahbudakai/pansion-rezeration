package com.pansiyonapp.pension;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.UUID;

import org.springframework.stereotype.Component;

import com.pansiyonapp.common.ApiException;

/** The pension's own calendar: "today" and wall-clock deadlines are always in its time zone. */
@Component
public class PensionTime {

    private static final LocalTime OPTION_EXPIRY_TIME = LocalTime.of(18, 0);

    private final PensionRepository pensions;
    private final Clock clock;

    public PensionTime(PensionRepository pensions, Clock clock) {
        this.pensions = pensions;
        this.clock = clock;
    }

    public ZoneId zone(UUID pensionId) {
        Pension pension = pensions.findById(pensionId).orElseThrow(() -> new ApiException(404, "NOT_FOUND"));
        return ZoneId.of(pension.getTimezone());
    }

    public LocalDate today(UUID pensionId) {
        return LocalDate.now(clock.withZone(zone(pensionId)));
    }

    /** Tomorrow 18:00 in the pension's time zone. */
    public Instant defaultOptionExpiry(UUID pensionId) {
        ZoneId zone = zone(pensionId);
        return LocalDate.now(clock.withZone(zone)).plusDays(1).atTime(OPTION_EXPIRY_TIME).atZone(zone).toInstant();
    }
}
