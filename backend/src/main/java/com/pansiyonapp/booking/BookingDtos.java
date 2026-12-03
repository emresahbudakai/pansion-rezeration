package com.pansiyonapp.booking;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class BookingDtos {

    private BookingDtos() {
    }

    public record StayDto(UUID id, UUID bookingId, UUID roomId, LocalDate checkIn, LocalDate checkOut,
            int guestCount, StayStatus status, CancelReason cancelReason, Instant optionExpiresAt,
            boolean paymentReceived, boolean depositReceived, Long depositAmountMinor, String currency) {

        public static StayDto of(Stay s) {
            return new StayDto(s.getId(), s.getBookingId(), s.getRoomId(), s.getCheckIn(), s.getCheckOut(),
                    s.getGuestCount(), s.getStatus(), s.getCancelReason(), s.getOptionExpiresAt(),
                    s.isPaymentReceived(), s.isDepositReceived(), s.getDepositAmountMinor(), s.getCurrency());
        }
    }

    public record FreeRoom(UUID roomId, String name, int beds, UUID groupId) {
    }

    public record AvailabilityResponse(int nights, List<FreeRoom> rooms) {
    }

    /** One stay on the occupancy grid; the client derives the short guest name ("Fatma Y."). */
    public record OccupancyStay(UUID stayId, UUID bookingId, UUID roomId, LocalDate checkIn, LocalDate checkOut,
            StayStatus status, String guestName, int guestCount, boolean paymentReceived, Instant optionExpiresAt) {
    }

    public record OccupancyResponse(LocalDate from, LocalDate to, List<OccupancyStay> stays) {
    }
}
