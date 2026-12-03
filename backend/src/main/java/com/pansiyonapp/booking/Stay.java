package com.pansiyonapp.booking;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "stay")
public class Stay {

    @Id
    @GeneratedValue
    private UUID id;

    @Column(name = "pension_id", nullable = false)
    private UUID pensionId;

    @Column(name = "booking_id", nullable = false)
    private UUID bookingId;

    @Column(name = "room_id", nullable = false)
    private UUID roomId;

    @Column(name = "check_in", nullable = false)
    private LocalDate checkIn;

    @Column(name = "check_out", nullable = false)
    private LocalDate checkOut;

    @Column(name = "guest_count", nullable = false)
    private int guestCount;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private StayStatus status;

    @Enumerated(EnumType.STRING)
    @Column(name = "cancel_reason")
    private CancelReason cancelReason;

    /** Status the stay had when it was cancelled; set exactly when status is CANCELLED. */
    @Enumerated(EnumType.STRING)
    @Column(name = "status_before_cancel")
    private StayStatus statusBeforeCancel;

    @Column(name = "option_expires_at")
    private Instant optionExpiresAt;

    @Column(name = "payment_received", nullable = false)
    private boolean paymentReceived;

    @Column(name = "deposit_received", nullable = false)
    private boolean depositReceived;

    @Column(name = "deposit_amount_minor")
    private Long depositAmountMinor;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(length = 3)
    private String currency;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "updated_by", nullable = false)
    private UUID updatedBy;

    /** Optimistic lock: a write based on a stale read fails (409 STAY_CHANGED) instead of undoing a newer one. */
    @Version
    @Column(nullable = false)
    private long version;

    protected Stay() {
    }

    public Stay(UUID pensionId, UUID bookingId, UUID roomId, LocalDate checkIn, LocalDate checkOut, int guestCount,
            StayStatus status, Instant optionExpiresAt, Instant now, UUID updatedBy) {
        this.pensionId = pensionId;
        this.bookingId = bookingId;
        this.roomId = roomId;
        this.checkIn = checkIn;
        this.checkOut = checkOut;
        this.guestCount = guestCount;
        this.status = status;
        this.optionExpiresAt = optionExpiresAt;
        this.createdAt = now;
        this.updatedAt = now;
        this.updatedBy = updatedBy;
    }

    public UUID getId() {
        return id;
    }

    public UUID getPensionId() {
        return pensionId;
    }

    public UUID getBookingId() {
        return bookingId;
    }

    public UUID getRoomId() {
        return roomId;
    }

    public LocalDate getCheckIn() {
        return checkIn;
    }

    public LocalDate getCheckOut() {
        return checkOut;
    }

    public int getGuestCount() {
        return guestCount;
    }

    public StayStatus getStatus() {
        return status;
    }

    public CancelReason getCancelReason() {
        return cancelReason;
    }

    public StayStatus getStatusBeforeCancel() {
        return statusBeforeCancel;
    }

    public Instant getOptionExpiresAt() {
        return optionExpiresAt;
    }

    public boolean isPaymentReceived() {
        return paymentReceived;
    }

    public boolean isDepositReceived() {
        return depositReceived;
    }

    public Long getDepositAmountMinor() {
        return depositAmountMinor;
    }

    public String getCurrency() {
        return currency;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public UUID getUpdatedBy() {
        return updatedBy;
    }

    public void setRoomId(UUID roomId) {
        this.roomId = roomId;
    }

    public void setCheckIn(LocalDate checkIn) {
        this.checkIn = checkIn;
    }

    public void setCheckOut(LocalDate checkOut) {
        this.checkOut = checkOut;
    }

    public void setGuestCount(int guestCount) {
        this.guestCount = guestCount;
    }

    public void setStatus(StayStatus status) {
        this.status = status;
    }

    public void setCancelReason(CancelReason cancelReason) {
        this.cancelReason = cancelReason;
    }

    public void setStatusBeforeCancel(StayStatus statusBeforeCancel) {
        this.statusBeforeCancel = statusBeforeCancel;
    }

    public void setOptionExpiresAt(Instant optionExpiresAt) {
        this.optionExpiresAt = optionExpiresAt;
    }

    public void setPaymentReceived(boolean paymentReceived) {
        this.paymentReceived = paymentReceived;
    }

    public void setDepositReceived(boolean depositReceived) {
        this.depositReceived = depositReceived;
    }

    public void setDepositAmountMinor(Long depositAmountMinor) {
        this.depositAmountMinor = depositAmountMinor;
    }

    public void setCurrency(String currency) {
        this.currency = currency;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }

    public void setUpdatedBy(UUID updatedBy) {
        this.updatedBy = updatedBy;
    }
}
