package com.pansiyonapp.scheduler;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

class MinuteJobTest {

    private static final Instant NOW = Instant.parse("2030-01-01T10:00:00Z");

    private final List<String> calls = new ArrayList<>();

    private MinuteStep step(String name, boolean fail) {
        return now -> {
            calls.add(name + "@" + now);
            if (fail) {
                throw new IllegalStateException("secret guest name");
            }
        };
    }

    /** Every instant() call returns a later time, so a step list that re-reads the clock would be caught. */
    private static final class TickingClock extends Clock {
        private int n;

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return NOW.plusSeconds(n++);
        }
    }

    @Test
    void runsStepsInOrderWithSameInstant() {
        new MinuteJob(new TickingClock(), List.of(step("a", false), step("b", false))).tick();
        assertEquals(List.of("a@" + NOW, "b@" + NOW), calls);
    }

    @Test
    void failingStepDoesNotStopNext() {
        new MinuteJob(Clock.fixed(NOW, ZoneOffset.UTC), List.of(step("a", true), step("b", false))).tick();
        assertEquals(List.of("a@" + NOW, "b@" + NOW), calls);
    }
}
