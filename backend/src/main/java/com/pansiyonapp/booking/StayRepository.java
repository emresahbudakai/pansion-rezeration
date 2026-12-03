package com.pansiyonapp.booking;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface StayRepository extends JpaRepository<Stay, UUID> {

    List<Stay> findByBookingIdOrderByCheckInAscIdAsc(UUID bookingId);
}
