package com.pansiyonapp.scheduler;

import java.time.Instant;

/** One unit of work the {@link MinuteJob} runs every minute. */
public interface MinuteStep {

    void run(Instant now);
}
