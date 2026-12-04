package com.pansiyonapp.guest;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.jspecify.annotations.Nullable;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Request and response shapes of the guest endpoints. Name and note bounds are checked in {@link GuestService}. */
public final class GuestDtos {

    private GuestDtos() {
    }

    /** {@code visitCount}: bookings with this guest as contact that have at least one CHECKED_IN or CHECKED_OUT stay. */
    public record GuestSummary(UUID id, String name, @Nullable String phone, @Nullable String note, int visitCount) {
    }

    public record GuestStay(UUID stayId, UUID bookingId, UUID roomId, String roomName, LocalDate checkIn,
            LocalDate checkOut, int guestCount, String status, @Nullable String cancelReason) {
    }

    public record GuestDetail(GuestSummary guest, List<GuestStay> stays) {
    }

    public record LookupRequest(@NotNull String phone) {
    }

    public record LookupResponse(@Nullable GuestSummary guest) {
    }

    public record SearchRequest(@NotNull @Size(min = 1, max = 50) String query) {
    }

    public record UpdateGuestRequest(String name, String phone, String note) {
    }

    public record MergeRequest(@NotNull UUID sourceGuestId, String name, String note) {
    }
}
