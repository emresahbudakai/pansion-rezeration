package com.pansiyonapp.scheduler;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/** Fires the minute job on the minute. Tests switch it off with {@code app.scheduler.enabled=false}. */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "app.scheduler.enabled", havingValue = "true", matchIfMissing = true)
public class SchedulerConfig {

    private final MinuteJob minuteJob;

    public SchedulerConfig(MinuteJob minuteJob) {
        this.minuteJob = minuteJob;
    }

    @Scheduled(cron = "0 * * * * *")
    void everyMinute() {
        minuteJob.tick();
    }
}
