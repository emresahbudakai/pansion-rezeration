package com.pansiyonapp.booking;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface StayRepository extends JpaRepository<Stay, UUID> {

    List<Stay> findByBookingIdOrderByCheckInAscIdAsc(UUID bookingId);

    /** Row-locks the stays in id order, so concurrent cancel/restore calls cannot deadlock. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Stay s where s.id in :ids order by s.id")
    List<Stay> lockAllById(@Param("ids") java.util.Collection<UUID> ids);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Stay s where s.bookingId = :bookingId order by s.id")
    List<Stay> lockByBookingId(@Param("bookingId") UUID bookingId);

    /** Scalar lookup: does not put the stay into the persistence context (it must first be read under lock). */
    @Query("select s.bookingId from Stay s where s.id = :id")
    java.util.Optional<UUID> findBookingId(@Param("id") UUID id);
}
