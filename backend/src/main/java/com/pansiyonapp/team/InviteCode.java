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
@Table(name = "invite_code")
public class InviteCode {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "pension_id", nullable = false)
    private UUID pensionId;

    @Column(nullable = false)
    private String code;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(length = 60)
    private String name;

    @Column(name = "used_at")
    private Instant usedAt;

    @Column(name = "used_by")
    private UUID usedBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected InviteCode() {
    }

    public InviteCode(UUID pensionId, String code, Role role, String name, Instant expiresAt, Instant createdAt) {
        this.name = name;
        this.pensionId = pensionId;
        this.code = code;
        this.role = role;
        this.expiresAt = expiresAt;
        this.createdAt = createdAt;
    }

    public void markUsed(UUID userId, Instant at) {
        this.usedBy = userId;
        this.usedAt = at;
    }

    public UUID getId() {
        return id;
    }

    public UUID getPensionId() {
        return pensionId;
    }

    public String getCode() {
        return code;
    }

    public Role getRole() {
        return role;
    }

    public String getName() {
        return name;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getUsedAt() {
        return usedAt;
    }
}
