package com.pansiyonapp.pension;

import java.time.Instant;
import java.time.LocalTime;
import java.util.UUID;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "pension")
public class Pension {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(nullable = false)
    private String name;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "country_code", nullable = false, length = 2)
    private String countryCode;

    @Column(nullable = false)
    private String timezone;

    @Column(name = "location_url")
    private String locationUrl;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(name = "default_currency", nullable = false, length = 3)
    private String defaultCurrency;

    @Column(name = "morning_time", nullable = false)
    private LocalTime morningTime;

    @Column(name = "evening_time", nullable = false)
    private LocalTime eveningTime;

    @Column(name = "deposit_tracking", nullable = false)
    private boolean depositTracking;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Column(name = "purge_after")
    private Instant purgeAfter;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected Pension() {
    }

    /** New pension with the schema defaults (TRY, 08:00 / 21:00, deposit tracking off). */
    public Pension(String name, String countryCode, String timezone, Instant createdAt) {
        this.name = name;
        this.countryCode = countryCode;
        this.timezone = timezone;
        this.defaultCurrency = "TRY";
        this.morningTime = LocalTime.of(8, 0);
        this.eveningTime = LocalTime.of(21, 0);
        this.depositTracking = false;
        this.createdAt = createdAt;
    }

    public void setName(String name) {
        this.name = name;
    }

    public void setCountryCode(String countryCode) {
        this.countryCode = countryCode;
    }

    public void setTimezone(String timezone) {
        this.timezone = timezone;
    }

    public void setLocationUrl(String locationUrl) {
        this.locationUrl = locationUrl;
    }

    public void setMorningTime(LocalTime morningTime) {
        this.morningTime = morningTime;
    }

    public void setEveningTime(LocalTime eveningTime) {
        this.eveningTime = eveningTime;
    }

    public void setDepositTracking(boolean depositTracking) {
        this.depositTracking = depositTracking;
    }

    public UUID getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getCountryCode() {
        return countryCode;
    }

    public String getTimezone() {
        return timezone;
    }

    public String getDefaultCurrency() {
        return defaultCurrency;
    }

    public String getLocationUrl() {
        return locationUrl;
    }

    public LocalTime getMorningTime() {
        return morningTime;
    }

    public LocalTime getEveningTime() {
        return eveningTime;
    }

    public boolean isDepositTracking() {
        return depositTracking;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }
}
