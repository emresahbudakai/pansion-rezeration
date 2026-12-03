package com.pansiyonapp.booking;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "booking")
public class Booking {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "pension_id", nullable = false)
    private UUID pensionId;

    @Column(name = "contact_guest_id", nullable = false)
    private UUID contactGuestId;

    @Column(name = "created_by", nullable = false)
    private UUID createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected Booking() {
    }

    public Booking(UUID pensionId, UUID contactGuestId, UUID createdBy, Instant createdAt) {
        this.pensionId = pensionId;
        this.contactGuestId = contactGuestId;
        this.createdBy = createdBy;
        this.createdAt = createdAt;
    }

    public UUID getId() {
        return id;
    }

    public UUID getPensionId() {
        return pensionId;
    }

    public UUID getContactGuestId() {
        return contactGuestId;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setContactGuestId(UUID contactGuestId) {
        this.contactGuestId = contactGuestId;
    }
}
