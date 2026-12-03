package com.pansiyonapp.testsupport;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

/**
 * Settable clock for tests. Registered as the @Primary clock in IntegrationTest.SharedConfig
 * Starts at the real current time so JWT validation (which uses the system clock) is unaffected.
 */
public class MutableClock extends Clock {

    private volatile Instant now = Instant.now();

    public void advance(Duration d) {
        now = now.plus(d);
    }

    public void set(Instant instant) {
        now = instant;
    }

    @Override
    public ZoneId getZone() {
        return ZoneOffset.UTC;
    }

    /** A zone-carrying view; it still reads the (mutable) instant of this clock. */
    @Override
    public Clock withZone(ZoneId zone) {
        return new ZonedView(zone);
    }

    @Override
    public Instant instant() {
        return now;
    }

    private final class ZonedView extends Clock {
        private final ZoneId zone;

        ZonedView(ZoneId zone) {
            this.zone = zone;
        }

        @Override
        public ZoneId getZone() {
            return zone;
        }

        @Override
        public Clock withZone(ZoneId other) {
            return new ZonedView(other);
        }

        @Override
        public Instant instant() {
            return MutableClock.this.instant();
        }
    }
}
