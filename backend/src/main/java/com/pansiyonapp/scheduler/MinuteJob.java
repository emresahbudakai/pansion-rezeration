package com.pansiyonapp.scheduler;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.pansiyonapp.booking.AutoCheckout;
import com.pansiyonapp.notification.DailyNotifications;
import com.pansiyonapp.notification.OptionExpiryNotifications;
import com.pansiyonapp.notification.PushReceipts;
import com.pansiyonapp.user.AccountDeletion;

/**
 * Runs the periodic steps in the order written in the constructor (not by {@code @Order}). Every step gets the
 * same instant; a failing step is logged without its message (it may carry guest data) and does not stop the next.
 */
@Component
public class MinuteJob {

    private static final Logger log = LoggerFactory.getLogger(MinuteJob.class);

    private final Clock clock;
    private final List<MinuteStep> steps;

    @Autowired
    public MinuteJob(Clock clock, AutoCheckout autoCheckout, DailyNotifications dailyNotifications,
            OptionExpiryNotifications optionExpiryNotifications,
            PushReceipts pushReceipts, AccountDeletion accountDeletion) {
        this(clock, List.of(autoCheckout, dailyNotifications, optionExpiryNotifications, pushReceipts, accountDeletion));
    }

    MinuteJob(Clock clock, List<MinuteStep> steps) {
        this.clock = clock;
        this.steps = steps;
    }

    public void tick() {
        Instant now = clock.instant();
        for (MinuteStep step : steps) {
            try {
                step.run(now);
            } catch (RuntimeException e) {
                log.warn("minute step failed: {} ({})", step.getClass().getSimpleName(), e.getClass().getName());
            }
        }
    }
}
