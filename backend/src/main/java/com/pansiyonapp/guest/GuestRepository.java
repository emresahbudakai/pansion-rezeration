package com.pansiyonapp.guest;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface GuestRepository extends JpaRepository<Guest, UUID> {

    Optional<Guest> findByPensionIdAndPhoneE164(UUID pensionId, String phoneE164);
}
