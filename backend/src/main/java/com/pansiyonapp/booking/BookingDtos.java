package com.pansiyonapp.booking;

import static io.swagger.v3.oas.annotations.media.Schema.RequiredMode.REQUIRED;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.jspecify.annotations.Nullable;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public final class BookingDtos {

    private BookingDtos() {
    }

    public record StayDto(UUID id, UUID bookingId, UUID roomId, LocalDate checkIn, LocalDate checkOut,
            int guestCount, StayStatus status, @Nullable CancelReason cancelReason, @Nullable Instant optionExpiresAt,
            boolean paymentReceived, boolean depositReceived, @Nullable Long depositAmountMinor, @Nullable String currency) {

        public static StayDto of(Stay s) {
            return new StayDto(s.getId(), s.getBookingId(), s.getRoomId(), s.getCheckIn(), s.getCheckOut(),
                    s.getGuestCount(), s.getStatus(), s.getCancelReason(), s.getOptionExpiresAt(),
                    s.isPaymentReceived(), s.isDepositReceived(), s.getDepositAmountMinor(), s.getCurrency());
        }
    }

    public record FreeRoom(UUID roomId, String name, int beds, UUID groupId) {
    }

    /** {@code optionRoomIds}: rooms not free only because of options; a booking may still override those. */
    public record AvailabilityResponse(int nights, List<FreeRoom> rooms, List<UUID> optionRoomIds) {
    }

    /** One stay on the occupancy grid; the client derives the short guest name ("Fatma Y."). */
    public record OccupancyStay(UUID stayId, UUID bookingId, UUID roomId, LocalDate checkIn, LocalDate checkOut,
            StayStatus status, String guestName, int guestCount, boolean paymentReceived,
            @Nullable Instant optionExpiresAt) {
    }

    public record OccupancyResponse(LocalDate from, LocalDate to, List<OccupancyStay> stays) {
    }

    /** One room of a booking request or a stay change, as checked by {@link StayConflicts}. */
    public record RoomRange(UUID roomId, LocalDate checkIn, LocalDate checkOut, int guestCount) {
    }

    /** A stay blocking a requested range; part of the 409 STAY_CONFLICT body. */
    public record StayConflict(UUID roomId, String roomName, UUID stayId, String guestName, LocalDate checkIn,
            LocalDate checkOut, StayStatus status) {
    }

    /** {@code checkIn}/{@code checkOut}: this room's own dates, both or neither; absent means the booking's dates. */
    public record BookingRoom(@NotNull UUID roomId,
            @Schema(requiredMode = REQUIRED) @Min(1) @Max(50) int guestCount,
            @Nullable LocalDate checkIn,
            @Nullable LocalDate checkOut) {
    }

    /**
     * {@code optionExpiresAt} only counts with {@code option}; {@code guestPresent} only for a stay that began
     * before today. The single deposit goes to the first room's stay.
     */
    public record CreateBookingRequest(
            @NotNull String phone,
            @NotBlank @Size(min = 1, max = 80) String name,
            @Schema(description = "Guest note, full replace: for a known phone the stored note becomes this value;"
                    + " absent, null or blank clears it. Send the pre-filled note to keep it.")
            @Size(max = 200) String note,
            @NotNull LocalDate checkIn,
            @NotNull LocalDate checkOut,
            @NotNull @Size(min = 1, max = 30) List<@NotNull @Valid BookingRoom> rooms,
            @Schema(requiredMode = REQUIRED) boolean option,
            Instant optionExpiresAt,
            Boolean guestPresent,
            @Schema(requiredMode = REQUIRED) boolean depositReceived,
            @PositiveOrZero Long depositAmountMinor,
            @Schema(requiredMode = REQUIRED) boolean overrideOptions) {
    }

    public record CreateBookingResponse(UUID bookingId, UUID guestId, List<StayDto> stays,
            List<UUID> overriddenStayIds) {
    }

    public record StayGuest(UUID id, String name, @Nullable String phone, @Nullable String note) {
    }

    /** Another stay of the same booking, cancelled ones included. */
    public record SiblingStay(UUID stayId, UUID roomId, String roomName, LocalDate checkIn, LocalDate checkOut,
            int guestCount, StayStatus status) {
    }

    public record LastChange(String userName, Instant at) {
    }

    /** {@link StayDto} fields plus room, guest, sibling stays and the latest audit entry. */
    public record StayDetail(UUID id, UUID bookingId, UUID roomId, LocalDate checkIn, LocalDate checkOut,
            int guestCount, StayStatus status, @Nullable CancelReason cancelReason, @Nullable Instant optionExpiresAt,
            boolean paymentReceived, boolean depositReceived, @Nullable Long depositAmountMinor, @Nullable String currency,
            String roomName, StayGuest guest, List<SiblingStay> siblings, @Nullable LastChange lastChange) {

        public static StayDetail of(StayDto s, String roomName, StayGuest guest, List<SiblingStay> siblings,
                LastChange lastChange) {
            return new StayDetail(s.id(), s.bookingId(), s.roomId(), s.checkIn(), s.checkOut(), s.guestCount(),
                    s.status(), s.cancelReason(), s.optionExpiresAt(), s.paymentReceived(), s.depositReceived(),
                    s.depositAmountMinor(), s.currency(), roomName, guest, siblings, lastChange);
        }
    }

    public record PaymentRequest(@Schema(requiredMode = REQUIRED) boolean received) {
    }

    public record OptionExpiryRequest(@NotNull @Schema(requiredMode = REQUIRED) Instant optionExpiresAt) {
    }

    /**
     * Partial stay edit: absent fields stay as they are. A room or date change moves the whole stay and is
     * checked for conflicts; extending is just a later {@code checkOut}.
     */
    public record UpdateStayRequest(
            UUID roomId,
            LocalDate checkIn,
            LocalDate checkOut,
            @Min(1) @Max(50) Integer guestCount,
            Boolean depositReceived,
            @PositiveOrZero Long depositAmountMinor,
            @Schema(requiredMode = REQUIRED) boolean overrideOptions) {
    }

    public record UpdateStayResponse(StayDto stay, List<UUID> overriddenStayIds) {
    }

    /** Reasons a client may give; OPTION_OVERRIDDEN is only ever set by the system. */
    public enum CancelRequestReason {
        CANCELLED, NO_SHOW, OPTION_RELEASED
    }

    public enum CancelScope {
        STAY, BOOKING
    }

    public record CancelRequest(@NotNull @Schema(requiredMode = REQUIRED) CancelRequestReason reason,
            @NotNull @Schema(requiredMode = REQUIRED) CancelScope scope) {
    }

    public record CancelResponse(List<UUID> cancelledStayIds) {
    }

    public record RestoreRequest(
            @NotNull @Size(min = 1, max = 30) @Schema(requiredMode = REQUIRED) List<@NotNull UUID> stayIds) {
    }

    public record CheckInManyRequest(
            @NotNull @Size(min = 1, max = 30) @Schema(requiredMode = REQUIRED) List<@NotNull UUID> stayIds) {
    }

    /** One row of a Today list; guest is the booking's contact guest. */
    public record TodayItem(UUID stayId, UUID bookingId, UUID roomId, String roomName, String guestName,
            @Nullable String guestPhone, int guestCount, LocalDate checkIn, LocalDate checkOut, int nights, StayStatus status,
            boolean paymentReceived, @Nullable Instant optionExpiresAt) {
    }

    public record TodayAttention(List<TodayItem> overdueArrivals, List<TodayItem> expiredOptions) {
    }

    public record Today(LocalDate date, List<TodayItem> arrivals, List<TodayItem> departuresTomorrow,
            TodayAttention attention) {
    }
}
