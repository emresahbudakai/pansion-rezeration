package com.pansiyonapp.team;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "membership")
public class Membership {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "pension_id", nullable = false)
    private UUID pensionId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @Column(name = "notifications_enabled", nullable = false)
    private boolean notificationsEnabled;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected Membership() {
    }

    public Membership(UUID userId, UUID pensionId, Role role, boolean notificationsEnabled, Instant createdAt) {
        this.userId = userId;
        this.pensionId = pensionId;
        this.role = role;
        this.notificationsEnabled = notificationsEnabled;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public void setNotificationsEnabled(boolean notificationsEnabled) {
        this.notificationsEnabled = notificationsEnabled;
    }

    public void setRole(Role role) {
        this.role = role;
    }

    public UUID getUserId() {
        return userId;
    }

    public UUID getPensionId() {
        return pensionId;
    }

    public Role getRole() {
        return role;
    }

    public boolean isNotificationsEnabled() {
        return notificationsEnabled;
    }
}
