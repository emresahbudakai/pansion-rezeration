package com.pansiyonapp.team;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "invite_attempt")
public class InviteAttempt {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "attempted_at", nullable = false)
    private Instant attemptedAt;

    @Column(nullable = false)
    private boolean success;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected InviteAttempt() {
    }

    public InviteAttempt(UUID userId, Instant attemptedAt, boolean success) {
        this.userId = userId;
        this.attemptedAt = attemptedAt;
        this.success = success;
        this.createdAt = attemptedAt;
    }
}
