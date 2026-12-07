package com.pansiyonapp.team;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

import jakarta.persistence.LockModeType;

public interface InviteCodeRepository extends JpaRepository<InviteCode, UUID> {

    boolean existsByCode(String code);

    /** Row-locked, so two users cannot redeem the same code concurrently. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<InviteCode> findByCode(String code);

    List<InviteCode> findByPensionIdAndUsedAtIsNullAndExpiresAtAfterOrderByExpiresAtAsc(UUID pensionId, Instant now);

    Optional<InviteCode> findByPensionIdAndCodeAndUsedAtIsNullAndExpiresAtAfter(UUID pensionId, String code,
            Instant now);
}
